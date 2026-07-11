import os
import uuid
import json
import asyncio
import numpy as np
from pathlib import Path
from qdrant_client import QdrantClient
from qdrant_client.models import Distance, VectorParams, PointStruct, Filter, FieldCondition, MatchValue

from backend.core.config import settings
import structlog

logger = structlog.get_logger()

# Initialize Qdrant client using URL
qdrant_client = QdrantClient(url=settings.QDRANT_URL)

COLLECTION_NAME = "user_memories"

# Removed strict API key check for free-tier compatibility

def get_embeddings_client():
    """Returns dynamic langchain embeddings provider and its dimension size."""
    if settings.OPENAI_API_KEY and "YOUR_OPENAI" not in settings.OPENAI_API_KEY:
        try:
            from langchain_openai import OpenAIEmbeddings
            return OpenAIEmbeddings(openai_api_key=settings.OPENAI_API_KEY), 1536
        except ImportError:
            pass
    if settings.GEMINI_API_KEY and "YOUR_GEMINI" not in settings.GEMINI_API_KEY:
        try:
            from langchain_google_genai import GoogleGenerativeAIEmbeddings
            return GoogleGenerativeAIEmbeddings(google_api_key=settings.GEMINI_API_KEY, model="models/embedding-001"), 768
        except ImportError:
            pass
    try:
        from langchain_huggingface import HuggingFaceEmbeddings
        return HuggingFaceEmbeddings(model_name="all-MiniLM-L6-v2"), 384
    except ImportError as e:
        logger.error("HuggingFaceEmbeddings import failed. Please install langchain-huggingface.")
        raise e

def get_embedding(text: str) -> list[float]:
    """Gets text vector embedding using standard configured embeddings client."""
    client_emb, _ = get_embeddings_client()
    if not client_emb:
        raise ValueError("No valid embeddings client configured.")
    try:
        return client_emb.embed_query(text)
    except Exception as e:
        logger.error("Embeddings API request failed:", error=str(e))
        raise e

# Initialize user memories vector collection lazily
_collection_initialized = False

async def ensure_collection():
    global _collection_initialized
    if _collection_initialized:
        return
    def _init():
        _, emb_size = get_embeddings_client()
        collections = qdrant_client.get_collections().collections
        exists = any(c.name == COLLECTION_NAME for c in collections)
        if not exists:
            qdrant_client.create_collection(
                collection_name=COLLECTION_NAME,
                vectors_config=VectorParams(size=emb_size, distance=Distance.COSINE),
            )
            logger.info("Qdrant collection created successfully", collection=COLLECTION_NAME, size=emb_size)
    try:
        await asyncio.to_thread(_init)
        _collection_initialized = True
    except Exception as e:
        logger.error("Failed to check or initialize Qdrant collection", error=str(e))
        raise e

async def add_user_memory(profile_id: str, memory_type: str, content: str, metadata: dict = None):
    """Saves user memory record asynchronously in Qdrant."""
    await ensure_collection()
    metadata = metadata or {}
    
    # Run vector generation and database store in a thread pool to avoid blocking the event loop
    def _store():
        vector = get_embedding(content)
        point_id = str(uuid.uuid4())
        payload = {
            "profile_id": str(profile_id),
            "type": memory_type,
            "content": content,
            "metadata": metadata
        }
        
        qdrant_client.upsert(
            collection_name=COLLECTION_NAME,
            points=[
                PointStruct(
                    id=point_id,
                    vector=vector,
                    payload=payload
                )
            ]
        )
        return point_id

    return await asyncio.to_thread(_store)

async def get_relevant_memories(profile_id: str, query: str, limit: int = 5) -> list[str]:
    """Queries Qdrant vector database for matching preferences by profile_id."""
    try:
        await ensure_collection()
    except Exception:
        return []
        
    def _query():
        vector = get_embedding(query)
        
        # Apply strict query filter by profile_id
        search_filter = Filter(
            must=[
                FieldCondition(
                    key="profile_id",
                    match=MatchValue(value=str(profile_id))
                )
            ]
        )
        
        results = qdrant_client.query_points(
            collection_name=COLLECTION_NAME,
            query=vector,
            query_filter=search_filter,
            limit=limit,
            score_threshold=0.6 # Only retrieve relevant scores
        )
        
        return [r.payload["content"] for r in results.points if r.payload]

    try:
        return await asyncio.to_thread(_query)
    except Exception as e:
        logger.error("Failed to retrieve memories from Qdrant", error=str(e))
        return []

async def extract_and_save_preferences(profile_id: str, query: str, result: dict):
    """Triggers ChatGroq synthesis to learn preferences from finished searches."""
    if not result:
        return
        
    from backend.agents.agents import get_llm, clean_json_response
    
    prompt = f"""You are an expert consumer preferences extractor.
Analyze the user's shopping query, their constraints, and the recommended product.
User Query: "{query}"
Top Recommended Pick: "{result.get('top_pick')}"
Reasoning: "{result.get('top_pick_reason')}"
Trade-offs: {json.dumps(result.get('trade_offs', []))}

Extract 1 to 3 key user preferences or brand choices implied in this search session.
For example, "User prefers Lenovo laptops", "User prioritizes price/budget over performance", "User requires dedicated GPU for gaming".

Return your response ONLY as a JSON array of strings, representing the extracted preferences. Do not include any explanation or markdown formatting.
[
  "User prefers Lenovo laptops",
  "User prioritizes budget under 50000"
]
"""
    try:
        llm = get_llm()
        response = await llm.ainvoke(prompt)
        content = clean_json_response(response.content)
        preferences = json.loads(content)
        for pref in preferences:
            await add_user_memory(profile_id, "preference", pref, {"query": query})
            logger.info("Stored user memory", profile_id=profile_id, pref=pref)
    except Exception as e:
        logger.error("Failed to extract preferences", error=str(e))
