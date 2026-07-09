from uuid import uuid4, UUID
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select

from backend.schemas.schemas import WishlistCreate, WishlistResponse, WishlistUpdate
from backend.models.models import WishlistItem, FamilyProfile, User
from backend.core.database import get_db
from backend.api.v1.dependencies import get_current_user

router = APIRouter()

@router.get("", response_model=List[WishlistResponse])
async def list_wishlist(
    profile_id: UUID = Query(..., description="The profile ID to fetch wishlist for"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Retrieve all wishlist items associated with a family profile and user."""
    # Ensure profile belongs to current user
    profile_stmt = select(FamilyProfile).where(
        FamilyProfile.id == profile_id,
        FamilyProfile.user_id == current_user.id
    )
    profile_res = await db.execute(profile_stmt)
    profile = profile_res.scalars().first()
    if not profile:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Profile not found or access denied"
        )

    stmt = select(WishlistItem).where(WishlistItem.profile_id == profile_id).order_by(WishlistItem.created_at.desc())
    result = await db.execute(stmt)
    return result.scalars().all()

@router.post("", response_model=WishlistResponse, status_code=status.HTTP_201_CREATED)
async def create_wishlist_item(
    payload: WishlistCreate,
    profile_id: UUID = Query(..., description="The profile ID to add wishlist for"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Add a new item to the wishlist for a given profile."""
    # Ensure profile belongs to current user
    profile_stmt = select(FamilyProfile).where(
        FamilyProfile.id == profile_id,
        FamilyProfile.user_id == current_user.id
    )
    profile_res = await db.execute(profile_stmt)
    profile = profile_res.scalars().first()
    if not profile:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Profile not found or access denied"
        )

    new_item = WishlistItem(
        id=uuid4(),
        profile_id=profile_id,
        product_name=payload.product_name,
        product_url=payload.product_url,
        current_price=None,
        target_price=payload.target_price,
        category=payload.category,
        status="monitoring"
    )
    db.add(new_item)
    await db.commit()
    await db.refresh(new_item)
    return new_item

@router.patch("/{wishlist_id}", response_model=WishlistResponse)
async def update_wishlist_item(
    wishlist_id: UUID,
    payload: WishlistUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Update a wishlist item's target price or status."""
    stmt = select(WishlistItem).join(FamilyProfile).where(
        WishlistItem.id == wishlist_id,
        FamilyProfile.user_id == current_user.id
    )
    result = await db.execute(stmt)
    item = result.scalars().first()
    if not item:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Wishlist item not found or access denied"
        )

    if payload.target_price is not None:
        item.target_price = payload.target_price
    if payload.status is not None:
        item.status = payload.status

    db.add(item)
    await db.commit()
    await db.refresh(item)
    return item

@router.delete("/{wishlist_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_wishlist_item(
    wishlist_id: UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Remove an item from the wishlist."""
    stmt = select(WishlistItem).join(FamilyProfile).where(
        WishlistItem.id == wishlist_id,
        FamilyProfile.user_id == current_user.id
    )
    result = await db.execute(stmt)
    item = result.scalars().first()
    if not item:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Wishlist item not found or access denied"
        )

    await db.delete(item)
    await db.commit()
    return None
