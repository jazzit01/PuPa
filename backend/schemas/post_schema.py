from pydantic import BaseModel
from typing import Optional
from datetime import datetime

# 1. Incoming Data (What the App sends to create a post)
class PostCreate(BaseModel):
    content: Optional[str] = None
    image_url: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None

# 2. Outgoing Data (What the Feed shows)
# We include a nested "User" object so the feed knows WHO posted it.
class UserInFeed(BaseModel):
    username: str
    user_type: str

class PostResponse(BaseModel):
    id: int
    content: Optional[str]
    image_url: Optional[str]
    created_at: datetime
    owner: UserInFeed  # <--- Nested User Info
    
    class Config:
        from_attributes = True