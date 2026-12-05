from pydantic import BaseModel, Field, field_validator, model_validator
from typing import List, Optional, Literal
from datetime import datetime
from services.geo import GeoFields

# 1. User Info inside a Post
class UserOut(BaseModel):
    id: int
    username: str
    profile_image_url: Optional[str] = None # <--- CRITICAL FIX: Allows null
    full_name: Optional[str] = None
    user_type: Optional[str] = None
    college_name: Optional[str] = Field(default=None, validation_alias="public_college_name")
    is_verified_partner: bool = False
    student_verified: bool = False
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
class PollInput(BaseModel):
    question: str | None = Field(default=None, max_length=280)
    is_duel: bool = False
    options: list[str] = Field(min_length=2, max_length=4)

    @field_validator('options')
    @classmethod
    def clean_options(cls, values):
        options = [value.strip() for value in values]
        if any(not option or len(option) > 80 for option in options) or len({o.casefold() for o in options}) != len(options):
            raise ValueError('Choose two to four distinct options of at most 80 characters')
        return options


    @model_validator(mode='after')
    def duel_has_two_options(self):
        if self.is_duel and len(self.options) != 2:
            raise ValueError('Choose two duel options')
        return self


class PromptInput(BaseModel):
    kind: Literal['rate', 'ask']
    question: str = Field(min_length=1, max_length=280)

    @field_validator('question', mode='before')
    @classmethod
    def trim(cls, value):
        return value.strip() if isinstance(value, str) else value


class RatingInput(BaseModel):
    score: int = Field(strict=True, ge=1, le=10)


class AnswerInput(BaseModel):
    content: str = Field(min_length=1, max_length=600)

    @field_validator('content', mode='before')
    @classmethod
    def trim(cls, value):
        return value.strip() if isinstance(value, str) else value


class PostCreate(GeoFields):
    category: Literal['general', 'collab'] = 'general'
    roles_needed: list[str] = Field(default_factory=list, max_length=8)
    campus_only: bool = False

    @field_validator('roles_needed')
    @classmethod
    def clean_roles(cls, values):
        roles = [value.strip().lower() for value in values]
        if any(not role or len(role) > 24 or not all(c.isalnum() or c in ' -_' for c in role) for role in roles):
            raise ValueError('Use short role names')
        return list(dict.fromkeys(roles))

    poll: PollInput | None = None
    prompt: PromptInput | None = None

    @model_validator(mode='after')
    def one_interactive_attachment(self):
        if self.poll and self.prompt:
            raise ValueError('Choose one interactive attachment')
        return self

    media_keys: list[str] = Field(default_factory=list, max_length=4)
    content: Optional[str] = Field(default=None, max_length=5000)
    image_url: Optional[str] = None
    video_url: Optional[str] = None
    location_name: Optional[str] = None
    repost_of_id: Optional[int] = None
    media_key: str | None = Field(default=None, max_length=512)

class PostResponse(BaseModel):
    category: Literal['general', 'collab'] = 'general'
    roles_needed: list[str] = Field(default_factory=list)
    campus_only: bool = False
    id: int
    content: Optional[str] = None
    image_url: Optional[str] = None
    video_url: Optional[str] = None
    created_at: datetime
    media_key: str | None = None
    city_id: str | None = None
    campus_id: int | None = None
    latitude: float | None = None
    longitude: float | None = None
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
    photo_urls: list[str] = Field(default_factory=list)
    poll: dict | None = None
    prompt: dict | None = None
    
    # Allow recursion for reposts, but make it optional
    original_post: Optional['PostResponse'] = None
    
    class Config:
        from_attributes = True

# Resolve circular reference
PostResponse.model_rebuild()
CommentOut.model_rebuild()


class PostReactionInput(BaseModel):
    reaction: Literal['like', 'fire', 'laugh', 'celebrate', 'support', 'sad'] | None
