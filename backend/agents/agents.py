import os
import json
import asyncio
import httpx
import operator
from typing import TypedDict, List, Dict, Any, Optional, Callable, Annotated
from pydantic import BaseModel
from langgraph.graph import StateGraph, END
from langchain_groq import ChatGroq
from backend.core.config import settings
import structlog

logger = structlog.get_logger()

# --- Pydantic Data Models ---

class Product(BaseModel):
    name: str
    brand: str
    model: str
    price: int
    currency: str = "INR"
    source_url: str
    source_site: str
    specifications: Dict[str, Any] = {}
    image_url: Optional[str] = None
    rating: Optional[float] = None

class QueryPlan(BaseModel):
    category: str
    budget_min: Optional[int] = None
    budget_max: int
    currency: str = "INR"
    purpose: List[str] = []
    priorities: List[str] = []
    constraints: List[str] = []
    search_queries: List[str] = []

class ReviewSummary(BaseModel):
    product_model: str
    overall_sentiment: float
    pros: List[str]
    cons: List[str]
    key_highlights: List[str]

class PriceComparison(BaseModel):
    product_model: str
    lowest_price: int
    lowest_price_site: str
    offers: List[Dict[str, Any]] = []

class ComparisonTable(BaseModel):
    products: List[str]
    features: List[Dict[str, Any]] = []  # List of {name: str, values: list[str], winner: str}
    scores: Dict[str, float] = {}

class FinalRecommendation(BaseModel):
    top_pick: str
    top_pick_reason: str
    runner_up: Optional[str] = None
    runner_up_reason: Optional[str] = None
    buy_link: str
    trade_offs: List[str] = []
    generated_at: str

# --- Graph State ---

class ShoppingState(TypedDict):
    query: str
    profile_id: str
    plan: Optional[QueryPlan]
    products: List[Product]
    reviews: Dict[str, ReviewSummary]
    price_data: Dict[str, PriceComparison]
    comparison: Optional[ComparisonTable]
    recommendation: Optional[FinalRecommendation]
    sse_callback: Optional[Callable[[str, str, str], Any]]
    errors: Annotated[List[str], operator.add]

# --- Tavily Async Search Helper ---

async def tavily_search(query: str, search_depth: str = "basic") -> str:
    """Executes a search via Tavily API and returns text context."""
    api_key = settings.TAVILY_API_KEY
    if not api_key or "YOUR_TAVILY_API_KEY" in api_key:
        return "[Error: Tavily API Key is missing or placeholders used]"
        
    url = "https://api.tavily.com/search"
    headers = {"Content-Type": "application/json"}
    payload = {
        "api_key": api_key,
        "query": query,
        "search_depth": search_depth,
        "max_results": 5
    }
    
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            res = await client.post(url, headers=headers, json=payload)
            if res.status_code == 200:
                data = res.json()
                results = data.get("results", [])
                context = []
                for idx, r in enumerate(results):
                    context.append(f"Source [{idx+1}]: {r.get('title')}\nURL: {r.get('url')}\nSnippet: {r.get('content')}\n")
                return "\n".join(context)
            else:
                return f"[Error: Tavily returned status {res.status_code}]"
    except Exception as e:
        return f"[Error connecting to Tavily: {str(e)}]"

# --- SSE Helper ---

async def emit_progress(state: ShoppingState, step: str, message: str, status: str = "active"):
    """Emits progress via the SSE callback in state."""
    callback = state.get("sse_callback")
    if callback:
        if asyncio.iscoroutinefunction(callback):
            await callback(step, message, status)
        else:
            callback(step, message, status)

# --- LLM Client Helpers ---

def get_llm():
    """Returns a primary ChatGroq instance, configured with fallbacks to Gemini and OpenAI if keys exist."""
    api_key = settings.GROQ_API_KEY
    if not api_key or "YOUR_GROQ_API_KEY" in api_key:
        fallback = get_fallback_llm()
        if fallback:
            return fallback
        raise ValueError("Groq API Key is not set, and no fallback API keys (GEMINI_API_KEY, OPENAI_API_KEY) are configured in backend/.env")
    
    primary_llm = ChatGroq(
        temperature=0.1,
        model_name="llama-3.3-70b-versatile",
        api_key=api_key,
        timeout=45.0
    )
    
    fallbacks = []
    
    # Try Gemini as first fallback
    if settings.GEMINI_API_KEY and "YOUR_GEMINI" not in settings.GEMINI_API_KEY:
        try:
            from langchain_google_genai import ChatGoogleGenerativeAI
            fallbacks.append(ChatGoogleGenerativeAI(
                model="gemini-1.5-flash",
                temperature=0.1,
                google_api_key=settings.GEMINI_API_KEY,
                timeout=45.0
            ))
        except ImportError:
            pass
            
    # Try OpenAI as second fallback
    if settings.OPENAI_API_KEY and "YOUR_OPENAI" not in settings.OPENAI_API_KEY:
        try:
            from langchain_openai import ChatOpenAI
            fallbacks.append(ChatOpenAI(
                model="gpt-4o-mini",
                temperature=0.1,
                api_key=settings.OPENAI_API_KEY,
                timeout=45.0
            ))
        except ImportError:
            pass
            
    if fallbacks:
        return primary_llm.with_fallbacks(fallbacks)
        
    return primary_llm

def get_fallback_llm():
    """Helper to return the first available fallback LLM when Groq is not configured."""
    if settings.GEMINI_API_KEY and "YOUR_GEMINI" not in settings.GEMINI_API_KEY:
        try:
            from langchain_google_genai import ChatGoogleGenerativeAI
            return ChatGoogleGenerativeAI(
                model="gemini-1.5-flash",
                temperature=0.1,
                google_api_key=settings.GEMINI_API_KEY,
                timeout=45.0
            )
        except ImportError:
            pass
    if settings.OPENAI_API_KEY and "YOUR_OPENAI" not in settings.OPENAI_API_KEY:
        try:
            from langchain_openai import ChatOpenAI
            return ChatOpenAI(
                model="gpt-4o-mini",
                temperature=0.1,
                api_key=settings.OPENAI_API_KEY,
                timeout=45.0
            )
        except ImportError:
            pass
    return None

def clean_json_response(text: str) -> str:
    """Cleans code blocks or trailing strings to isolate raw JSON."""
    text = text.strip()
    if text.startswith("```json"):
        text = text[7:]
    if text.startswith("```"):
        text = text[3:]
    if text.endswith("```"):
        text = text[:-3]
    return text.strip()

async def invoke_with_retry(llm, prompt, max_retries=3, delay=5.0):
    """Invokes LLM with retry logic and exponential backoff for rate limits."""
    for attempt in range(max_retries):
        try:
            return await llm.ainvoke(prompt)
        except Exception as e:
            err_msg = str(e).lower()
            if ("rate limit" in err_msg or "429" in err_msg or "tpm" in err_msg) and attempt < max_retries - 1:
                wait_time = delay * (2 ** attempt)
                logger.warning("Rate limit hit, retrying", wait_time=wait_time, attempt=attempt + 1, max_retries=max_retries)
                await asyncio.sleep(wait_time)
            else:
                raise e

# --- Agent Node Functions ---

async def planner_node(state: ShoppingState) -> Dict[str, Any]:
    """planner agent analyzes query requirements and crafts search strategy."""
    await emit_progress(state, "planner", "Analyzing query requirements & constraints...", "active")
    
    # Query vector database for profile's historical preferences/memories
    memories = []
    profile_id = state.get("profile_id")
    if profile_id:
        try:
            from backend.core.memory import get_relevant_memories
            memories = await get_relevant_memories(profile_id, state["query"])
            if memories:
                logger.info("Retrieved relevant memories", profile_id=profile_id, count=len(memories))
        except Exception as e:
            logger.error("Failed to fetch memories for planner", error=str(e))

    memory_context = ""
    if memories:
        memory_context = "Known User Preferences (incorporate these into your planning details):\n" + "\n".join(f"- {m}" for m in memories) + "\n\n"

    llm = get_llm()
    prompt = f"""You are an expert shopping assistant planner.
Analyze the user's query and any known user preferences to produce a structured shopping research plan.

{memory_context}
User Query: "{state['query']}"

Planning Guidelines:
1. **Analyze Category**: Determine the exact product category (e.g., laptop, smartphone, air conditioner, smart watch, gaming console). If the user's query is ambiguous (e.g., does not specify whether they want a phone, laptop, or tablet for a task), infer the most logical category based on the budget and purpose. For example, for 'gaming experience under 30000', smartphones are highly suited, whereas laptops under 30000 cannot run games well. For 'office work under 30000', laptops or tablets might be inferred.
2. **Budget Limits**: 
   - Parse the maximum budget. If the user specifies "under 40000", `budget_max` is 40000. If no budget is specified, assume a reasonable, realistic market budget for a good product in that category (e.g. 50000 for laptops, 25000 for smartphones).
   - Set `budget_min` to a reasonable starting price for decent quality (e.g., 20000 for a 40000 phone, 40000 for a 60000 laptop).
3. **Purpose & Priorities**: List the primary purposes (e.g., "gaming", "office work", "high refresh rate gaming", "heating and cooling") and priorities (e.g., "GPU performance", "processor speed", "inverter rating", "camera zoom").
4. **Search Queries Construction**: Generate exactly 2 optimized search queries to feed to the search engine.
   - Avoid future timeline keywords or speculative terms (e.g., do NOT include "upcoming", "leaked", "concept", or unreleased years in the query). Target models currently available.
   - **Query 1 (High-end & Latest)**: Target the latest, highest-spec products close to the maximum budget. Include the budget ceiling (e.g., "best gaming smartphones under 40000 INR price list").
   - **Query 2 (Value Alternatives)**: Target exceptional value-for-money products in a slightly lower price tier that still offer high specs (e.g., "best value for money specifications mobile under 30000 to 35000 INR").

Return your response ONLY as a JSON object matching this structure:
{{
  "category": "laptop", // e.g., laptop, smartphone, headphones, etc.
  "budget_min": 50000, // minimum budget in INR if specified, otherwise null
  "budget_max": 70000, // maximum budget in INR. If unspecified, assume a reasonable default.
  "currency": "INR",
  "purpose": ["purpose 1", "purpose 2"],
  "priorities": ["priority 1", "priority 2"],
  "constraints": ["constraint 1"],
  "search_queries": ["optimized search query 1", "optimized search query 2"]
}}
"""
    try:
        response = await invoke_with_retry(llm, prompt)
        content = clean_json_response(response.content)
        plan_dict = json.loads(content)
        plan = QueryPlan(**plan_dict)
        
        await emit_progress(state, "planner", f"Query analyzed: Category '{plan.category}', Budget Max {plan.currency} {plan.budget_max}", "complete")
        return {"plan": plan}
    except Exception as e:
        error_msg = f"Planner failed: {str(e)}"
        await emit_progress(state, "planner", f"Error: {error_msg}", "complete")
        return {"errors": state.get("errors", []) + [error_msg]}

async def search_node(state: ShoppingState) -> Dict[str, Any]:
    """search agent uses Tavily to locate product candidates."""
    if not state.get("plan"):
        return {}
        
    await emit_progress(state, "search", "Searching e-commerce stores & product listings...", "active")
    
    plan = state["plan"]
    search_queries = plan.search_queries[:2]  # Limit to 2 queries for speed and API usage
    
    search_tasks = [tavily_search(q) for q in search_queries]
    search_results = await asyncio.gather(*search_tasks)
    combined_results = "\n\n".join(search_results)
    
    llm = get_llm()
    plan_info = f"""
Category: {plan.category}
Budget: {plan.budget_min or 0} to {plan.budget_max} {plan.currency}
Purpose: {', '.join(plan.purpose) if plan.purpose else 'General'}
Priorities: {', '.join(plan.priorities) if plan.priorities else 'General'}
Constraints: {', '.join(plan.constraints) if plan.constraints else 'None'}
"""
    prompt = f"""You are an expert product extraction agent. Your job is to analyze search results and extract up to 8 distinct candidate products (minimum 5, if available) that match the user's shopping plan.
 
User Query: "{state['query']}"
Target Requirements:
{plan_info}
 
Search Results:
{combined_results}
 
Extraction Guidelines (Follow strictly):
1. **Extract Up to 8 Products**: Try to extract up to 8 unique, relevant products that are currently sold in India. This allows room for price verification and filtering.
2. **Anti-Hallucination & Existence Check**:
   - Only extract real, existing, and currently available products in the Indian market.
   - Do NOT extract speculative, unreleased, rumored, or future models (e.g., do NOT extract "Infinix GT 30", "Tecno Pova 8", or "Motorola Edge 70" if they are not yet officially released).
   - Carefully verify from the snippets that the product has been officially launched and is currently sold. If a snippet describes a product as 'upcoming', 'expected price', 'expected launch', 'rumored', 'leak', or 'concept', skip it.
   - Ensure the brand and model names are exact and represent real, purchasable units.
   - If you cannot find at least 5 real, launched products in the search results, list only the ones you can verify exist. Do NOT invent, guess, or hallucinate products to fill the list.
3. **Category & Constraints**: All products must belong to the "{plan.category}" category.
4. **Estimated Budget Range**: The price of every product should ideally be less than or equal to {plan.budget_max} {plan.currency} according to search result snippets. Skip any product clearly priced above {plan.budget_max}.
5. **Primary vs. Value Candidates**:
   - Aim to include high-quality options priced closest to the budget maximum (typically in the 80% to 100% range of the budget).
   - Also aim to include value-for-money alternatives at a lower price point (typically in the 50% to 80% range of the budget).
6. **Detailed Specifications**: In the `specifications` object, extract 4-6 key hardware specs (e.g., Processor/CPU, RAM, GPU/Graphics, Display refresh rate/panel type, Battery capacity, Camera setup, AC compressor/star rating).
7. **Accurate Prices**: Extract the real price in INR as an integer (e.g., 28999).
 
Return your response ONLY as a JSON array of products. Do not include any explanations or extra text.
[
  {{
    "name": "Brand Model (e.g. Poco X6 Pro 5G)",
    "brand": "Brand",
    "model": "Model",
    "price": 28999,
    "currency": "INR",
    "source_url": "URL of listing",
    "source_site": "Amazon",
    "specifications": {{"Processor": "Dimensity 8300 Ultra", "RAM": "8GB LPDDR5X", "Storage": "256GB UFS 4.0", "Display": "120Hz AMOLED"}}
  }}
]
"""
    try:
        response = await invoke_with_retry(llm, prompt)
        content = clean_json_response(response.content)
        products_list = json.loads(content)
        
        products = []
        for p in products_list:
            try:
                raw_price = p.get("price")
                if isinstance(raw_price, str):
                    digits = "".join(c for c in raw_price if c.isdigit())
                    p["price"] = int(digits) if digits else None
                elif isinstance(raw_price, (int, float)):
                    p["price"] = int(raw_price)
                else:
                    p["price"] = None
                
                if p["price"] is not None and p.get("brand") and p.get("model"):
                    # Ensure standard default url/site if missing
                    if not p.get("source_url"):
                        p["source_url"] = "https://www.google.com/search?q=" + httpx.QueryParams({"q": f"{p.get('brand')} {p.get('model')}"}).__str__()
                    if not p.get("source_site"):
                        p["source_site"] = "Search"
                    products.append(Product(**p))
                else:
                    logger.warning("Skipping invalid product", product=p.get('name') or p.get('model'))
            except Exception as pe:
                logger.error("Failed parsing product", error=str(pe))
        
        prod_names = ", ".join([p.model for p in products])
        await emit_progress(state, "search", f"Found candidate products: {prod_names}", "complete")
        return {"products": products}
    except Exception as e:
        error_msg = f"Search failed: {str(e)}"
        await emit_progress(state, "search", f"Error: {error_msg}", "complete")
        return {"errors": state.get("errors", []) + [error_msg]}

async def review_node(state: ShoppingState) -> Dict[str, Any]:
    """review agent searches for user reviews and summarizes sentiment/pros/cons."""
    products = state.get("products", [])
    if not products:
        return {}
        
    await emit_progress(state, "review", "Scanning user reviews and professional writeups...", "active")
    
    reviews = {}
    llm = get_llm()
    
    sem = asyncio.Semaphore(2)
    
    # We fetch reviews for all candidates in parallel with concurrency limiting
    async def process_product_review(product: Product):
        search_query = f"{product.brand} {product.model} user reviews pros cons India"
        search_results = await tavily_search(search_query)
        
        prompt = f"""Analyze reviews and user feedback for the product: "{product.name}".
Search Results:
{search_results}

Synthesize this feedback. The overall_sentiment must be a float between 0.0 (very negative) and 1.0 (very positive).
Return your response ONLY as a JSON object matching this schema:
{{
  "product_model": "{product.model}",
  "overall_sentiment": 0.85,
  "pros": ["pro 1", "pro 2"],
  "cons": ["con 1", "con 2"],
  "key_highlights": ["highlight 1"]
}}
"""
        async with sem:
            response = await invoke_with_retry(llm, prompt)
        content = clean_json_response(response.content)
        review_dict = json.loads(content)
        return product.model, ReviewSummary(**review_dict)

    try:
        tasks = [process_product_review(p) for p in products]
        results = await asyncio.gather(*tasks)
        for model_name, summary in results:
            reviews[model_name] = summary
            
        await emit_progress(state, "review", "Aggregated reviews and sentiment scores for all candidates", "complete")
        return {"reviews": reviews}
    except Exception as e:
        error_msg = f"Review analyzer failed: {str(e)}"
        await emit_progress(state, "review", f"Error: {error_msg}", "complete")
        return {"errors": state.get("errors", []) + [error_msg]}

async def price_node(state: ShoppingState) -> Dict[str, Any]:
    """price agent checks multiple web stores for the best prices."""
    products = state.get("products", [])
    if not products:
        return {}
        
    await emit_progress(state, "price", "Comparing prices across e-commerce platforms...", "active")
    
    price_data = {}
    llm = get_llm()
    sem = asyncio.Semaphore(2)
    
    async def process_product_price(product: Product):
        search_query = f"{product.brand} {product.model} buy online lowest price India"
        search_results = await tavily_search(search_query)
        
        prompt = f"""Find all available store prices in India for the product: "{product.name}".
Search Results:
{search_results}

Identify the lowest price, the site hosting it, and list all offers found.
For each offer, extract the exact product page URL (e.g., the direct Amazon/Flipkart product page URL if available in the search results). Do not use generic search pages or main category page URLs unless absolutely no specific page is found.
Return your response ONLY as a JSON object matching this schema:
{{
  "product_model": "{product.model}",
  "lowest_price": 71490, // integer price in INR
  "lowest_price_site": "Flipkart",
  "offers": [
    {{"site": "Flipkart", "price": 71490, "url": "listing URL"}},
    {{"site": "Amazon", "price": 72990, "url": "listing URL"}}
  ]
}}
"""
        async with sem:
            response = await invoke_with_retry(llm, prompt)
        content = clean_json_response(response.content)
        price_dict = json.loads(content)
        return product.model, PriceComparison(**price_dict)

    try:
        tasks = [process_product_price(p) for p in products]
        results = await asyncio.gather(*tasks)
        for model_name, comparison in results:
            price_data[model_name] = comparison
            
        # Update product current prices and urls if lowest price is found
        for p in products:
            if p.model in price_data:
                comp_data = price_data[p.model]
                p.price = comp_data.lowest_price
                p.source_site = comp_data.lowest_price_site
                lowest_url = None
                if comp_data.offers:
                    for offer in comp_data.offers:
                        if offer.get("price") == p.price and offer.get("site") == p.source_site:
                            lowest_url = offer.get("url")
                            break
                    if not lowest_url:
                        lowest_url = comp_data.offers[0].get("url")
                if lowest_url:
                    p.source_url = lowest_url
                
        # Filter products that exceed budget_max
        plan = state.get("plan")
        filtered_products = []
        if plan and plan.budget_max:
            for p in products:
                if p.price <= plan.budget_max:
                    filtered_products.append(p)
                else:
                    logger.info("Filtering out product, price exceeds budget", model=p.model, price=p.price, budget=plan.budget_max)
            if filtered_products:
                products = filtered_products
            else:
                logger.warning("All extracted products exceeded the budget. Retaining original list.")
        
        # Limit to the top 5 candidates
        products = products[:5]

        await emit_progress(state, "price", "Price comparison details compiled", "complete")
        return {"price_data": price_data, "products": products}
    except Exception as e:
        error_msg = f"Price checker failed: {str(e)}"
        await emit_progress(state, "price", f"Error: {error_msg}", "complete")
        return {"errors": state.get("errors", []) + [error_msg]}

async def comparison_node(state: ShoppingState) -> Dict[str, Any]:
    """comparison agent scores candidates against user criteria."""
    products = state.get("products", [])
    plan = state.get("plan")
    if not products or not plan:
        return {}
        
    await emit_progress(state, "comparison", "Constructing specs matrix & weighted scorecard...", "active")
    
    llm = get_llm()
    products_json = json.dumps([p.model_dump() for p in products])
    reviews_json = json.dumps({k: v.model_dump() for k, v in state.get("reviews", {}).items()})
    prices_json = json.dumps({k: v.model_dump() for k, v in state.get("price_data", {}).items()})
    
    prompt = f"""You are an expert product benchmarking and comparison specialist.
Your job is to compare the {len(products)} candidate products side-by-side based on their technical specifications and score them on a scale of 0 to 10.

Products specifications:
{products_json}

User Priorities & Purpose:
- Purpose: {plan.purpose}
- Priorities: {plan.priorities}
- Constraints: {plan.constraints}

Scoring Guidelines (Follow strictly):
1. **100% Spec-Focused Rating**: Ignore user reviews/opinions. Score products strictly based on how their physical hardware/specifications align with the user's target "Purpose" and "Priorities".
2. **Specs Fit to Purpose (60% weight)**: Rate the quality of the hardware components (e.g. processor speed/model, GPU power, RAM capacity/speed, battery size, screen tech/refresh rate, AC capacity/tonnage, compressor quality, cooling features).
   - If the user's priority is "gaming", a product with a standard/entry-level processor and no cooling/high refresh rate screen MUST receive a very low score (e.g., 3 to 5 out of 10) even if it's cheap. A true gaming phone/laptop with dedicated graphics/high-end SoC must score high (e.g., 8 to 10 out of 10).
3. **Value for Money & Spec-to-Price Ratio (40% weight)**: Evaluate what level of hardware specifications is offered relative to its price. Lower-priced options should score high if they offer top-tier specs for their lower cost.
4. **Compare All Candidate Products**: Compare all the {len(products)} candidates. Produce a feature specs comparison table. The features in the table must include the key parameters compared (e.g. CPU/Processor, RAM/Memory, GPU/Graphics, Display, Battery/Power, Price/Value).
5. **Feature Winners**: For each feature row, select the winning product name that has the best specification for that feature.

Return your response ONLY as a JSON object matching this structure:
{{
  "products": {json.dumps([p.model for p in products])}, // Must align with the model names of the products
  "features": [
    {{
      "name": "Feature Category (e.g. CPU, GPU, Price, Battery)",
      "values": ["value for each product in the exact order above"],
      "winner": "Winning product model name"
    }}
  ],
  "scores": {{
    {", ".join([f'"{p.model}": 8.5' for p in products])}
  }}
}}
"""
    try:
        response = await invoke_with_retry(llm, prompt)
        content = clean_json_response(response.content)
        comp_dict = json.loads(content)
        comparison = ComparisonTable(**comp_dict)
        
        await emit_progress(state, "comparison", "Specs scorecard matrix successfully computed", "complete")
        return {"comparison": comparison}
    except Exception as e:
        error_msg = f"Comparison scorecard failed: {str(e)}"
        await emit_progress(state, "comparison", f"Error: {error_msg}", "complete")
        return {"errors": state.get("errors", []) + [error_msg]}

async def decision_node(state: ShoppingState) -> Dict[str, Any]:
    """decision agent issues the final recommendation and trade-offs."""
    products = state.get("products", [])
    comparison = state.get("comparison")
    plan = state.get("plan")
    if not products or not comparison or not plan:
        return {}
        
    await emit_progress(state, "decision", "Synthesizing final purchase recommendation...", "active")
    
    llm = get_llm()
    products_json = json.dumps([p.model_dump() for p in products])
    reviews_json = json.dumps({k: v.model_dump() for k, v in state.get("reviews", {}).items()})
    prices_json = json.dumps({k: v.model_dump() for k, v in state.get("price_data", {}).items()})
    
    prompt = f"""You are the lead shopping decision architect. Your job is to analyze the side-by-side spec comparison scorecard and write the final purchase recommendation report.

Candidate Products Details:
{products_json}

Comparison Matrix & Scores:
{json.dumps(comparison.model_dump())}

User Query: "{state['query']}"
User Constraints: {plan.constraints}

Report Requirements:
1. **Top Pick Selection**: From the candidate list, choose the product with the highest benchmark score as the "top_pick".
2. **Top Pick Reason**: Write a detailed, technical explanation (3-4 sentences) explaining why this product is the best recommendation. Refer to specific hardware details (like chipsets, RAM speeds, cooling technology, battery tech).
3. **Runner-up**: Choose a runner-up from the candidate list (if at least 2 products exist) and explain its trade-offs.
4. **Highlight Value/Side Options**: If there are lower-priced value options in the candidate list, discuss them. Explain: "If you want to save money, [Product Model] offers [Specification] at only [Price], saving you [Savings Amount] compared to our Top Pick, though you will trade off [sacrificed specification]."
5. **Trade-offs**: List 2-4 honest, technical hardware trade-offs of the top recommended products (e.g., heavier weight, slower charging, lack of headphone jack, or plastic frame).
6. **Buy Link**: Set the `buy_link` to the exact `source_url` of the chosen `top_pick` as specified in the candidate products list. Do not alter or hallucinate the URL.

Return your response ONLY as a JSON object matching this schema:
{{
  "top_pick": "Full Model Name of Top Pick",
  "top_pick_reason": "Detailed reasoning explaining the choice, including comparison with the side options and savings",
  "runner_up": "Full Model Name of Runner Up or null",
  "runner_up_reason": "Explanation of runner up choice or null",
  "buy_link": "https://url-of-lowest-price",
  "trade_offs": ["trade-off 1", "trade-off 2", "trade-off 3"]
}}
"""
    try:
        response = await invoke_with_retry(llm, prompt)
        content = clean_json_response(response.content)
        decision_dict = json.loads(content)
        
        import datetime
        decision_dict["generated_at"] = datetime.datetime.utcnow().isoformat()
        recommendation = FinalRecommendation(**decision_dict)
        
        await emit_progress(state, "decision", f"Recommendation finalized: Top pick '{recommendation.top_pick}'", "complete")
        
        # Emit pipeline completion event
        await emit_progress(state, "done", "Research report generated successfully!", "done")
        return {"recommendation": recommendation}
    except Exception as e:
        error_msg = f"Decision synthesizer failed: {str(e)}"
        await emit_progress(state, "decision", f"Error: {error_msg}", "complete")
        return {"errors": state.get("errors", []) + [error_msg]}

# --- LangGraph Orchestrator Setup ---

def create_shopping_graph() -> StateGraph:
    """Builds and compiles the search agent pipeline graph."""
    graph = StateGraph(ShoppingState)
    
    # Register Nodes
    graph.add_node("planner", planner_node)
    graph.add_node("search", search_node)
    graph.add_node("review", review_node)
    graph.add_node("price", price_node)
    graph.add_node("comparison", comparison_node)
    graph.add_node("decision", decision_node)
    
    # Configure Edges (skipping reddit node as requested)
    graph.set_entry_point("planner")
    graph.add_edge("planner", "search")
    
    # Parallel branch for reviews and price checks
    graph.add_edge("search", "review")
    graph.add_edge("search", "price")
    
    # Join parallel paths into comparison
    graph.add_edge("review", "comparison")
    graph.add_edge("price", "comparison")
    
    # Final decision routing
    graph.add_edge("comparison", "decision")
    graph.add_edge("decision", END)
    
    return graph.compile()

# Global compiled graph instance
compiled_graph = create_shopping_graph()
