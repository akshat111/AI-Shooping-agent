from uuid import uuid4, UUID
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select

from backend.schemas.schemas import ProfileCreate, ProfileResponse, ProfileUpdate
from backend.models.models import FamilyProfile, User
from backend.core.database import get_db
from backend.api.v1.dependencies import get_current_user

router = APIRouter()

@router.get("", response_model=List[ProfileResponse])
async def list_profiles(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Retrieve all profiles associated with the logged-in user."""
    stmt = select(FamilyProfile).where(FamilyProfile.user_id == current_user.id)
    result = await db.execute(stmt)
    return result.scalars().all()

@router.post("", response_model=ProfileResponse, status_code=status.HTTP_201_CREATED)
async def create_profile(
    payload: ProfileCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Create a new family profile."""
    new_profile = FamilyProfile(
        id=uuid4(),
        user_id=current_user.id,
        name=payload.name,
        avatar_emoji=payload.avatar_emoji or "👩",
        preferences=payload.preferences or {}
    )
    db.add(new_profile)
    await db.commit()
    await db.refresh(new_profile)
    return new_profile

@router.get("/{profile_id}", response_model=ProfileResponse)
async def get_profile(
    profile_id: UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Get details of a specific profile."""
    stmt = select(FamilyProfile).where(
        FamilyProfile.id == profile_id, 
        FamilyProfile.user_id == current_user.id
    )
    result = await db.execute(stmt)
    profile = result.scalars().first()
    
    if not profile:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Profile not found or access denied"
        )
    return profile

@router.patch("/{profile_id}", response_model=ProfileResponse)
async def update_profile(
    profile_id: UUID,
    payload: ProfileUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Update profile details."""
    stmt = select(FamilyProfile).where(
        FamilyProfile.id == profile_id, 
        FamilyProfile.user_id == current_user.id
    )
    result = await db.execute(stmt)
    profile = result.scalars().first()
    
    if not profile:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Profile not found or access denied"
        )
        
    if payload.name is not None:
        profile.name = payload.name
    if payload.avatar_emoji is not None:
        profile.avatar_emoji = payload.avatar_emoji
    if payload.preferences is not None:
        profile.preferences = payload.preferences
        
    db.add(profile)
    await db.commit()
    await db.refresh(profile)
    return profile

@router.delete("/{profile_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_profile(
    profile_id: UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Delete a profile."""
    stmt = select(FamilyProfile).where(
        FamilyProfile.id == profile_id, 
        FamilyProfile.user_id == current_user.id
    )
    result = await db.execute(stmt)
    profile = result.scalars().first()
    
    if not profile:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Profile not found or access denied"
        )
        
    # Block deleting the default profile if it's the only one left
    stmt_count = select(FamilyProfile).where(FamilyProfile.user_id == current_user.id)
    count_result = await db.execute(stmt_count)
    if len(count_result.scalars().all()) <= 1:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete the sole profile. At least one profile is required."
        )
        
    await db.delete(profile)
    await db.commit()
    return None
