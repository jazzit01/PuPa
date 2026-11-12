from pydantic import BaseModel, Field
from typing import List, Optional, Literal
from datetime import datetime

# 1. User Info inside a Post
class UserOut(BaseModel):
    id: int
    username: str
    profile_image_url: Optional[str] = None # <--- CRITICAL FIX: Allows null
    full_name: Optional[str] = None
    user_type: Optional[str] = None
    college_name: Optional[str] = Field(default=None, validation_alias="public_college_name")
    is_verified_partner: bool = False
    selected_plan: Optional[str] = None
    
    class Config:
        from_attributes = True

# 2. Comments
class CommentCreate(BaseModel):
    content: str = Field(min_length=1, max_length=2000)
    parent_id: int | None = None

class CommentOut(BaseModel):
    id: int
    content: str
    username: str
    user_id: int
    created_at: datetime
    parent_id: int | None = None
    likes_count: int = 0
    is_liked: bool = False
    replies: list["CommentOut"] = []

    class Config:
        from_attributes = True


class CommentResponse(BaseModel):
    id: int
    content: Optional[str] = ""
    username: str
    created_at: datetime
    class Config:
        from_attributes = True

# 3. Posts
class PostCreate(BaseModel):
    content: Optional[str] = Field(default=None, max_length=5000)
    image_url: Optional[str] = None
    video_url: Optional[str] = None
    latitude: Optional[float] = Field(default=None, ge=-90, le=90)
    longitude: Optional[float] = Field(default=None, ge=-180, le=180)
    location_name: Optional[str] = None
    repost_of_id: Optional[int] = None

class PostResponse(BaseModel):
    id: int
    content: Optional[str] = None
    image_url: Optional[str] = None
    video_url: Optional[str] = None
    created_at: datetime
    owner: UserOut  
    
    location_name: Optional[str] = None
    location_lat: Optional[float] = None
    location_long: Optional[float] = None

    likes_count: int = 0
    comments_count: int = 0
    shoutouts_count: int = 0
    is_liked: bool = False
    is_saved: bool = False
    my_reaction: Optional[str] = None
    reaction_counts: dict[str, int] = Field(default_factory=dict)
    matched_topics: List[str] = []
    owner_is_followed: bool = False
    same_college: bool = False
    engagement_score: int = 0
    
    # Allow recursion for reposts, but make it optional
    original_post: Optional['PostResponse'] = None
    
    class Config:
        from_attributes = True

# Resolve circular reference
PostResponse.model_rebuild()
CommentOut.model_rebuild()


class PostReactionInput(BaseModel):
    reaction: Literal['like', 'fire', 'laugh', 'celebrate', 'support', 'sad'] | None
