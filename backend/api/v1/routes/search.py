import asyncio
import json
import uuid
from typing import List
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.future import select
from sqlalchemy.ext.asyncio import AsyncSession
from backend.core.database import get_db, SessionLocal
from backend.models.models import SearchHistory, FamilyProfile, User
from backend.schemas.schemas import SearchQuery, SearchResultResponse
from backend.agents.agents import compiled_graph
from backend.api.v1.dependencies import get_current_user, get_user_from_token

import redis.asyncio as aioredis
from backend.core.config import settings
import structlog

logger = structlog.get_logger()

router = APIRouter()

# Redis-based job store
redis_client = aioredis.from_url(settings.REDIS_URL, decode_responses=True)

# In-memory fallback (restored)
_job_store = {}

async def get_job_data(job_id: str) -> dict | None:
    try:
        data = await redis_client.get(f"job:{job_id}")
        if data:
            return json.loads(data)
    except Exception as e:
        logger.warning(f"Redis GET failed, using in-memory fallback. Error: {str(e)}")
        
    return _job_store.get(job_id)

async def set_job_data(job_id: str, data: dict, expire: int = 3600):
    try:
        await redis_client.set(f"job:{job_id}", json.dumps(data), ex=expire)
    except Exception as e:
        logger.warning(f"Redis SET failed, using in-memory fallback. Error: {str(e)}")
        
    _job_store[job_id] = data

@router.post("")
async def create_search_job(
    payload: SearchQuery,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    # Verify profile belongs to user
    stmt = select(FamilyProfile).where(
        FamilyProfile.id == payload.profile_id,
        FamilyProfile.user_id == current_user.id
    )
    res = await db.execute(stmt)
    profile = res.scalars().first()
    if not profile:
        raise HTTPException(status_code=404, detail="Profile not found or access denied")
        
    job_id = str(uuid.uuid4())
    job_data = {
        "query": payload.query,
        "profile_id": str(payload.profile_id),
        "status": "pending",
        "result": None
    }
    await set_job_data(job_id, job_data)
    return {"job_id": job_id, "status": "accepted"}

@router.get("/{job_id}/stream")
async def stream_search_progress(
    job_id: str,
    token: str = Query(...),
    db: AsyncSession = Depends(get_db)
):
    current_user = await get_user_from_token(token, db)
    
    job = await get_job_data(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
        
    # Verify job profile belongs to user
    stmt = select(FamilyProfile).where(
        FamilyProfile.id == UUID(job["profile_id"]),
        FamilyProfile.user_id == current_user.id
    )
    res = await db.execute(stmt)
    profile = res.scalars().first()
    if not profile:
        raise HTTPException(status_code=404, detail="Job profile not found or access denied")
        
    queue = asyncio.Queue()
    
    # SSE progress callback
    async def sse_callback(step: str, message: str, status: str):
        await queue.put({
            "step": step,
            "message": message,
            "status": status
        })
        
    # Run the graph inside an asynchronous background task
    async def run_pipeline():
        initial_state = {
            "query": job["query"],
            "profile_id": job["profile_id"],
            "plan": None,
            "products": [],
            "reviews": {},
            "price_data": {},
            "comparison": None,
            "recommendation": None,
            "sse_callback": sse_callback,
            "errors": []
        }
        
        try:
            final_state = await compiled_graph.ainvoke(initial_state)
            
            # Format and cache search result if recommendation generated successfully
            if final_state.get("recommendation"):
                rec = final_state["recommendation"]
                comp = final_state["comparison"]
                
                # Format features dictionary to match frontend comparison matrix specs
                features_formatted = []
                for f in comp.features:
                    features_formatted.append({
                        "name": f.get("name"),
                        "values": f.get("values"),
                        "winner": f.get("winner")
                    })
                
                result_data = {
                    "top_pick": rec.top_pick,
                    "top_pick_reason": rec.top_pick_reason,
                    "runner_up": rec.runner_up or "None",
                    "runner_up_reason": rec.runner_up_reason or "N/A",
                    "buy_link": rec.buy_link,
                    "trade_offs": rec.trade_offs,
                    "plan": {
                        "category": final_state["plan"].category,
                        "budget_min": final_state["plan"].budget_min,
                        "budget_max": final_state["plan"].budget_max,
                        "currency": final_state["plan"].currency,
                        "purpose": final_state["plan"].purpose,
                        "priorities": final_state["plan"].priorities,
                        "constraints": final_state["plan"].constraints
                    } if final_state.get("plan") else None,
                    "products": [p.model_dump() for p in final_state.get("products", [])],
                    "reviews": {k: v.model_dump() for k, v in final_state.get("reviews", {}).items()} if final_state.get("reviews") else {},
                    "price_data": {k: v.model_dump() for k, v in final_state.get("price_data", {}).items()} if final_state.get("price_data") else {},
                    "comparison": {
                        "products": comp.products,
                        "features": features_formatted,
                        "scores": comp.scores
                    }
                }
                
                job_latest = await get_job_data(job_id) or job
                job_latest["result"] = result_data
                job_latest["status"] = "completed"
                await set_job_data(job_id, job_latest)

                # Persist completed search to database
                async with SessionLocal() as db:
                    try:
                        history_item = SearchHistory(
                            id=uuid.uuid4(),
                            profile_id=UUID(job_latest["profile_id"]),
                            query=job_latest["query"],
                            result=job_latest["result"]
                        )
                        db.add(history_item)
                        await db.commit()

                        # Trigger preference extraction asynchronously in the background
                        try:
                            from backend.core.memory import extract_and_save_preferences
                            asyncio.create_task(
                                extract_and_save_preferences(
                                    job_latest["profile_id"],
                                    job_latest["query"],
                                    job_latest["result"]
                                )
                            )
                        except Exception as mem_err:
                            logger.error("Failed to trigger preference memory extraction", error=str(mem_err))
                    except Exception as db_err:
                        logger.error("Failed to save search history to DB", error=str(db_err))
            else:
                job_latest = await get_job_data(job_id) or job
                job_latest["status"] = "failed"
                await set_job_data(job_id, job_latest)
                errors = final_state.get("errors", ["Unknown pipeline failure"])
                await sse_callback("error", f"Pipeline failed: {errors[-1]}", "complete")
        except Exception as e:
            job_latest = await get_job_data(job_id) or job
            job_latest["status"] = "failed"
            await set_job_data(job_id, job_latest)
            await sse_callback("error", f"Pipeline crashed: {str(e)}", "complete")
        finally:
            # Send end signal to event generator
            await queue.put(None)

    # Spawn background worker task
    asyncio.create_task(run_pipeline())
    
    async def event_generator():
        while True:
            item = await queue.get()
            if item is None:
                break
            yield f"data: {json.dumps(item)}\n\n"
            
    return StreamingResponse(event_generator(), media_type="text/event-stream")

@router.get("/history", response_model=List[SearchResultResponse])
async def get_search_history(
    profile_id: UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    # Verify profile belongs to user
    stmt = select(FamilyProfile).where(
        FamilyProfile.id == profile_id,
        FamilyProfile.user_id == current_user.id
    )
    res = await db.execute(stmt)
    profile = res.scalars().first()
    if not profile:
        raise HTTPException(status_code=404, detail="Profile not found or access denied")
        
    stmt = select(SearchHistory).where(SearchHistory.profile_id == profile_id).order_by(SearchHistory.created_at.desc())
    result = await db.execute(stmt)
    return result.scalars().all()

@router.get("/history/{history_id}", response_model=SearchResultResponse)
async def get_search_history_detail(
    history_id: UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    stmt = select(SearchHistory).join(FamilyProfile).where(
        SearchHistory.id == history_id,
        FamilyProfile.user_id == current_user.id
    )
    result = await db.execute(stmt)
    item = result.scalars().first()
    if not item:
        raise HTTPException(status_code=404, detail="History record not found or access denied")
    return item

@router.get("/{job_id}/result")
async def get_search_result(
    job_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    job = await get_job_data(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
        
    # Verify job profile belongs to user
    stmt = select(FamilyProfile).where(
        FamilyProfile.id == UUID(job["profile_id"]),
        FamilyProfile.user_id == current_user.id
    )
    res = await db.execute(stmt)
    profile = res.scalars().first()
    if not profile:
        raise HTTPException(status_code=404, detail="Job profile not found or access denied")
        
    return {
        "job_id": job_id,
        "query": job["query"],
        "result": job["result"]
    }
