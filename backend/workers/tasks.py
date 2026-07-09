import asyncio
import json
from datetime import datetime
from uuid import uuid4
from sqlalchemy.future import select
from backend.workers.celery_app import celery_app
from backend.core.database import SessionLocal
from backend.models.models import WishlistItem, Notification, FamilyProfile
from backend.agents.agents import tavily_search, clean_json_response, get_llm

async def fetch_current_product_price(product_name: str, product_url: str = None) -> int | None:
    """Uses Tavily search + LLM to fetch the current lowest price for the product in India."""
    # Build search query
    query = f"{product_name} buy online lowest price India"
    
    try:
        search_results = await tavily_search(query)
        # Check if Tavily returned an error
        if "[Error" in search_results:
            print(f"Tavily search error: {search_results}")
            return None
            
        llm = get_llm()
        prompt = f"""Identify the current lowest price in INR for the product: "{product_name}".
Search Results:
{search_results}

Return ONLY the lowest integer price in INR as JSON. If you cannot find a price, return null.
{{
  "price": 71490
}}
"""
        response = await llm.ainvoke(prompt)
        content = clean_json_response(response.content)
        data = json.loads(content)
        return data.get("price")
    except Exception as e:
        print(f"Failed to fetch price for {product_name}: {e}")
        return None

async def check_wishlist_prices_async():
    async with SessionLocal() as db:
        # Get all monitoring items
        stmt = select(WishlistItem).where(WishlistItem.status == "monitoring")
        res = await db.execute(stmt)
        items = res.scalars().all()
        
        for item in items:
            print(f"Checking price for item: {item.product_name}")
            current_price = await fetch_current_product_price(item.product_name, item.product_url)
            
            if current_price is not None:
                item.current_price = current_price
                item.last_checked_at = datetime.utcnow()
                
                # Check if target met
                if current_price <= item.target_price:
                    item.status = "triggered"
                    
                    # Create notification
                    profile_stmt = select(FamilyProfile).where(FamilyProfile.id == item.profile_id)
                    p_res = await db.execute(profile_stmt)
                    profile = p_res.scalars().first()
                    
                    if profile:
                        notification = Notification(
                            id=uuid4(),
                            user_id=profile.user_id,
                            profile_id=item.profile_id,
                            title="Price Drop Alert! 🎯",
                            message=f"Good news! '{item.product_name}' has dropped to {current_price} INR. Your target was {item.target_price} INR.",
                            is_read=False
                        )
                        db.add(notification)
                        
                        # Simulate sending email notification
                        print(f"Simulating Email notification to User {profile.user_id} regarding price drop of {item.product_name}")
                
                db.add(item)
        
        await db.commit()

@celery_app.task
def check_wishlist_prices():
    """Celery task to run the async wishlist price checking logic."""
    asyncio.run(check_wishlist_prices_async())
