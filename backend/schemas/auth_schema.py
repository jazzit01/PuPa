from pydantic import BaseModel, EmailStr, Field, validator
from typing import Optional, Literal
from datetime import date
import re

class UserSignup(BaseModel):
    # Universal
    email: EmailStr
    # Rule: Min 8 chars, must contain at least 1 letter and 1 number
    password: str = Field(..., min_length=8)
    
    username: str = Field(..., min_length=3, max_length=30, pattern="^^[a-zA-Z0-9_.]+$")
    full_name: str
    
    # Update: Gender is now required from Frontend
    gender: Literal["Male", "Female", "Other"]
    dob: date = "2000-01-01" # Keep default for now or add date picker later
    
    # Logic Switch
    user_type: Literal["normal", "partner", "college"] 
    
    # Specifics
    college_name: Optional[str] = None
    partner_details: Optional[str] = None 
    selected_plan: Optional[Literal["monthly", "yearly", "free_tier"]] = None 
    
    # Location
    address: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None

    # Custom Validator for Alphanumeric Password
    @validator('password')
    def password_alphanumeric(cls, v):
        if not re.search(r'[a-zA-Z]', v) or not re.search(r'\d', v):
            raise ValueError('Password must contain both letters and numbers')
        return v
        
# ... UserLogin and TokenResponse classes remain the same ...
class UserLogin(BaseModel):
    identifier: str
    password: str

class TokenResponse(BaseModel):
    access_token: str
    token_type: str
    user_id: str
    username: str

# --- PROFILE UPDATE SCHEMA ---
class UserUpdate(BaseModel):
    full_name: Optional[str] = None
    bio: Optional[str] = None
    profile_image_url: Optional[str] = None