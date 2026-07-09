from pydantic import BaseModel, EmailStr, Field
from uuid import UUID
from datetime import datetime
from typing import Any, List, Dict, Optional

# Auth Schemas
class UserRegister(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    email: EmailStr
    password: str = Field(..., min_length=6)

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class Token(BaseModel):
    access_token: str
    token_type: str
    refresh_token: Optional[str] = None

class TokenData(BaseModel):
    user_id: Optional[UUID] = None

# User Response
class UserResponse(BaseModel):
    id: UUID
    name: str
    email: EmailStr
    plan: str
    created_at: datetime

    class Config:
        from_attributes = True

class UserUpdate(BaseModel):
    name: Optional[str] = None
    email: Optional[EmailStr] = None

# Profile Schemas
class ProfileCreate(BaseModel):
    name: str
    avatar_emoji: Optional[str] = "👩"
    preferences: Optional[Dict[str, Any]] = None

class ProfileUpdate(BaseModel):
    name: Optional[str] = None
    avatar_emoji: Optional[str] = None
    preferences: Optional[Dict[str, Any]] = None

class ProfileResponse(BaseModel):
    id: UUID
    user_id: UUID
    name: str
    avatar_emoji: str
    preferences: Dict[str, Any]
    created_at: datetime

    class Config:
        from_attributes = True

# Search Schemas
class SearchQuery(BaseModel):
    query: str
    profile_id: UUID

class SearchResultResponse(BaseModel):
    id: UUID
    profile_id: UUID
    query: str
    result: Optional[Dict[str, Any]] = None
    created_at: datetime

    class Config:
        from_attributes = True

# Wishlist Schemas
class WishlistCreate(BaseModel):
    product_name: str
    product_url: Optional[str] = None
    target_price: int
    category: Optional[str] = None

class WishlistResponse(BaseModel):
    id: UUID
    profile_id: UUID
    product_name: str
    product_url: Optional[str] = None
    current_price: Optional[int] = None
    target_price: int
    category: Optional[str] = None
    status: str
    last_checked_at: datetime
    created_at: datetime

    class Config:
        from_attributes = True

class WishlistUpdate(BaseModel):
    target_price: Optional[int] = None
    status: Optional[str] = None  # "monitoring" | "triggered" | "purchased"

class NotificationResponse(BaseModel):
    id: UUID
    user_id: UUID
    profile_id: Optional[UUID] = None
    title: str
    message: str
    is_read: bool
    created_at: datetime

    class Config:
        from_attributes = True

