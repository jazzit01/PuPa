from pydantic import BaseModel
from typing import Optional
from datetime import datetime

# 1. Incoming Data
class PostCreate(BaseModel):
    content: Optional[str] = None
    image_url: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    location_name: Optional[str] = None

# 2. Outgoing Data
class UserInFeed(BaseModel):
    username: str
    user_type: str

class PostResponse(BaseModel):
    id: int
    content: Optional[str]
    image_url: Optional[str]
    created_at: datetime
    
    # --- NEW: ALLOW SENDING LOCATION ---
    location_lat: Optional[float] = None
    location_long: Optional[float] = None
    location_name: Optional[str] = None
    
    owner: UserInFeed 
    
    class Config:
        from_attributes = True