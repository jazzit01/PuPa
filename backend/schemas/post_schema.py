from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime

# 1. Incoming Data
class PostCreate(BaseModel):
    content: Optional[str] = None
    image_url: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    location_name: Optional[str] = None
    # If creating a shoutout, send the original ID here
    repost_of_id: Optional[int] = None

class CommentCreate(BaseModel):
    content: str

# 2. Outgoing Data
class UserInFeed(BaseModel):
    username: str
    user_type: str

class CommentResponse(BaseModel):
    id: int
    content: str
    username: str
    created_at: datetime

class PostResponse(BaseModel):
    id: int
    content: Optional[str]
    image_url: Optional[str]
    created_at: datetime
    
    location_lat: Optional[float] = None
    location_long: Optional[float] = None
    location_name: Optional[str] = None
    
    owner: UserInFeed 
    
    # --- NEW STATS ---
    likes_count: int = 0
    comments_count: int = 0
    shoutouts_count: int = 0 # How many times it was reposted
    
    is_liked: bool = False
    
    # For Shoutouts: Detailed info about the original post
    repost_of_id: Optional[int] = None
    original_post: Optional['PostResponse'] = None # Recursive definition!

    class Config:
        from_attributes = True

# Helper to fix recursive reference
PostResponse.model_rebuild()