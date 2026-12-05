from pydantic import BaseModel, field_validator, Field, EmailStr
from typing import Optional, Literal
from datetime import datetime, date
from services.geo import GeoFields

class UserSignup(GeoFields):
    username: str = Field(min_length=3, max_length=30, pattern=r"^[a-zA-Z0-9_.]+$")
    email: EmailStr
    password: str
    full_name: str = Field(min_length=1, max_length=100)
    dob: str
    gender: str
    user_type: Literal["normal", "partner"]
    college_name: Optional[str] = Field(default=None, max_length=120)
    partner_details: Optional[str] = Field(default=None, max_length=500)
    selected_plan: Optional[str] = None
    address: Optional[str] = Field(default=None, max_length=500)

    @field_validator("username", "email", mode="before")
    @classmethod
    def normalize_identity(cls, value):
        return value.strip().lower() if isinstance(value, str) else value

    @field_validator("dob")
    @classmethod
    def validate_dob(cls, value: str) -> str:
        parsed = date.fromisoformat(value)
        if parsed > date.today():
            raise ValueError("Birth date cannot be in the future")
        return value

class UserLogin(BaseModel):
    username: str
    password: str

class UserInfo(BaseModel):
    user_id: int
    username: str
    email: str
    full_name: str

class TokenResponse(BaseModel):
    access_token: str
    token_type: str
    user: UserInfo

class UserUpdate(GeoFields):
    ping_privacy: Literal['everyone', 'synced', 'campus_only'] | None = None
    full_name: Optional[str] = Field(default=None, min_length=1, max_length=100)
    bio: Optional[str] = Field(default=None, max_length=1000)
    profile_image_url: Optional[str] = None
    avatar_media_key: str | None = Field(default=None, max_length=512)
    cover_media_key: str | None = Field(default=None, max_length=512)
    cover_image_url: Optional[str] = Field(default=None, max_length=500)
    # 👇 NEW FIELDS
    college_name: Optional[str] = Field(default=None, max_length=120)
    partner_details: Optional[str] = Field(default=None, max_length=500) # We will use this for "Course/Year"
    username: Optional[str] = Field(default=None, min_length=3, max_length=30, pattern=r"^[a-zA-Z0-9_.]+$")

    contact_details: Optional[str] = Field(default=None, max_length=300)
    address: Optional[str] = Field(default=None, max_length=500)

class UserChangePassword(BaseModel):
    old_password: str
    new_password: str

class RecoveryRequest(BaseModel):
    email: EmailStr

class ForgotPasswordReset(BaseModel):
    token: str = Field(min_length=20, max_length=128)
    new_password: str

class UserSettingsUpdate(BaseModel):
    is_private: Optional[bool] = None
    show_college_public: Optional[bool] = None
    allow_message_requests: Optional[bool] = None
    ping_privacy: Literal['everyone', 'synced', 'campus_only'] | None = None

# --- THE FIX: EVERYTHING IS OPTIONAL ---
class NotificationResponse(BaseModel):
    id: int
    type: str
    sender_username: Optional[str] = "Unknown" 
    created_at: datetime
    post_id: Optional[int] = None

    class Config:
        from_attributes = True
