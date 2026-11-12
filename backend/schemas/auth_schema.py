from pydantic import BaseModel, field_validator, Field
from typing import Optional, Literal
from datetime import datetime, date

class UserSignup(BaseModel):
    username: str
    email: str
    password: str
    full_name: str
    dob: str
    gender: str
    user_type: Literal["normal", "partner"]
    college_name: Optional[str] = None
    partner_details: Optional[str] = None
    selected_plan: Optional[str] = None
    address: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None

    @field_validator("dob")
    @classmethod
    def validate_dob(cls, value: str) -> str:
        date.fromisoformat(value)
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

class UserUpdate(BaseModel):
    full_name: Optional[str] = None
    bio: Optional[str] = None
    profile_image_url: Optional[str] = None
    # 👇 NEW FIELDS
    college_name: Optional[str] = None
    partner_details: Optional[str] = None # We will use this for "Course/Year"
    username: Optional[str] = None

class UserChangePassword(BaseModel):
    old_password: str
    new_password: str

class RecoveryRequest(BaseModel):
    email: str = Field(min_length=3, max_length=254)

class ForgotPasswordReset(BaseModel):
    token: str = Field(min_length=20, max_length=128)
    new_password: str

class UserSettingsUpdate(BaseModel):
    is_private: Optional[bool] = None
    show_college_public: Optional[bool] = None
    allow_message_requests: Optional[bool] = None

# --- THE FIX: EVERYTHING IS OPTIONAL ---
class NotificationResponse(BaseModel):
    id: int
    type: str
    sender_username: Optional[str] = "Unknown" 
    created_at: datetime
    post_id: Optional[int] = None

    class Config:
        from_attributes = True
