from datetime import datetime, timedelta
from uuid import uuid4, UUID
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from pydantic import BaseModel

from typing import List
from backend.schemas.schemas import UserRegister, UserLogin, Token, UserResponse, UserUpdate, ProfileResponse
from backend.models.models import User, FamilyProfile, UserSession
from backend.core.database import get_db
from backend.core.security import (
    get_password_hash,
    verify_password,
    create_access_token,
    create_refresh_token,
    decode_token,
    verify_password as verify_token_hash # We can use verify_password to check hashed refresh tokens
)
from backend.api.v1.dependencies import get_current_user

router = APIRouter()

class RefreshRequest(BaseModel):
    refresh_token: str

class LogoutRequest(BaseModel):
    refresh_token: str

@router.post("/register", response_model=UserResponse)
async def register(payload: UserRegister, db: AsyncSession = Depends(get_db)):
    # Check if email already exists
    stmt = select(User).where(User.email == payload.email)
    result = await db.execute(stmt)
    existing_user = result.scalars().first()
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email already registered"
        )
        
    # Hash password and create user
    hashed_password = get_password_hash(payload.password)
    user_id = uuid4()
    new_user = User(
        id=user_id,
        name=payload.name,
        email=payload.email,
        hashed_password=hashed_password,
        plan="free"
    )
    db.add(new_user)
    await db.flush() # Ensure user ID is available
    
    # Automatically create default FamilyProfile for the user
    default_profile = FamilyProfile(
        id=uuid4(),
        user_id=new_user.id,
        name=payload.name,
        avatar_emoji="👩",
        preferences={}
    )
    db.add(default_profile)
    
    await db.commit()
    await db.refresh(new_user)
    return new_user

@router.post("/login", response_model=Token)
async def login(payload: UserLogin, db: AsyncSession = Depends(get_db)):
    # Query user
    stmt = select(User).where(User.email == payload.email)
    result = await db.execute(stmt)
    user = result.scalars().first()
    
    if not user or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
            headers={"WWW-Authenticate": "Bearer"}
        )
        
    # Generate tokens
    access_token = create_access_token(user.id)
    refresh_token = create_refresh_token(user.id)
    
    # Hash and save refresh token session in database
    # (Storing a bcrypt hash of the refresh token ensures that even if DB is compromised, active sessions are secure)
    refresh_token_hash = get_password_hash(refresh_token)
    session = UserSession(
        id=uuid4(),
        user_id=user.id,
        token_hash=refresh_token_hash,
        expires_at=datetime.utcnow() + timedelta(days=30)
    )
    db.add(session)
    await db.commit()
    
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "refresh_token": refresh_token
    }

@router.post("/refresh", response_model=Token)
async def refresh_tokens(payload: RefreshRequest, db: AsyncSession = Depends(get_db)):
    # Decode and verify refresh token structure
    token_data = decode_token(payload.refresh_token)
    if token_data is None or token_data.get("type") != "refresh":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid refresh token"
        )
        
    user_id_str = token_data.get("sub")
    try:
        user_uuid = UUID(user_id_str)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid user subject in token"
        )
        
    # Find all active sessions for this user in DB
    stmt = select(UserSession).where(UserSession.user_id == user_uuid)
    result = await db.execute(stmt)
    sessions = result.scalars().all()
    
    matching_session = None
    now = datetime.utcnow()
    
    # Find the matching unexpired session by verifying the token against the stored hash
    for session in sessions:
        if session.expires_at > now:
            # Check bcrypt verification of refresh token against stored hash
            if verify_token_hash(payload.refresh_token, session.token_hash):
                matching_session = session
                break
                
    if not matching_session:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Expired or invalid session"
        )
        
    # Generate new tokens (Access + Refresh rotation)
    new_access_token = create_access_token(user_uuid)
    new_refresh_token = create_refresh_token(user_uuid)
    
    # Remove old session and insert new rotated session
    await db.delete(matching_session)
    
    new_refresh_hash = get_password_hash(new_refresh_token)
    new_session = UserSession(
        id=uuid4(),
        user_id=user_uuid,
        token_hash=new_refresh_hash,
        expires_at=datetime.utcnow() + timedelta(days=30)
    )
    db.add(new_session)
    await db.commit()
    
    return {
        "access_token": new_access_token,
        "token_type": "bearer",
        "refresh_token": new_refresh_token
    }

@router.post("/logout")
async def logout(payload: LogoutRequest, db: AsyncSession = Depends(get_db)):
    token_data = decode_token(payload.refresh_token)
    if token_data is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid refresh token format"
        )
        
    user_id_str = token_data.get("sub")
    try:
        user_uuid = UUID(user_id_str)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid user subject"
        )
        
    # Find the session and delete it
    stmt = select(UserSession).where(UserSession.user_id == user_uuid)
    result = await db.execute(stmt)
    sessions = result.scalars().all()
    
    deleted = False
    for session in sessions:
        if verify_token_hash(payload.refresh_token, session.token_hash):
            await db.delete(session)
            deleted = True
            break
            
    if deleted:
        await db.commit()
        return {"status": "success", "message": "Logged out successfully"}
    else:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Session not found or already logged out"
        )

@router.get("/me", response_model=UserResponse)
async def get_me(current_user: User = Depends(get_current_user)):
    return current_user

@router.patch("/me", response_model=UserResponse)
async def update_me(
    payload: UserUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    if payload.name is not None:
        current_user.name = payload.name
    if payload.email is not None:
        # Check if email is already taken by another user
        if payload.email != current_user.email:
            stmt = select(User).where(User.email == payload.email)
            result = await db.execute(stmt)
            existing_user = result.scalars().first()
            if existing_user:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Email already in use"
                )
            current_user.email = payload.email
            
    db.add(current_user)
    await db.commit()
    await db.refresh(current_user)
    return current_user

@router.get("/me/profiles", response_model=List[ProfileResponse])
async def get_my_profiles(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    stmt = select(FamilyProfile).where(FamilyProfile.user_id == current_user.id)
    result = await db.execute(stmt)
    return result.scalars().all()
