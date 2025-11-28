from pydantic import BaseModel, EmailStr, Field
from typing import Optional, Literal
from datetime import date

# 1. The Shape of Data coming IN for Signup
class UserSignup(BaseModel):
    # --- Universal Fields (Everyone needs these) ---
    email: EmailStr
    password: str = Field(..., min_length=6)
    
    # NEW: Unique Handle (e.g., "ejaz_dev") - Alphanumeric, 3-30 chars
    username: str = Field(..., min_length=3, max_length=30, pattern="^[a-zA-Z0-9_]+$")
    
    full_name: str
    
    # NEW: Demographics
    dob: date  # Format: YYYY-MM-DD
    gender: Literal["Male", "Female", "Other", "Prefer not to say"]
    
    # Logic Switch
    user_type: Literal["normal", "business", "college"] 
    
    # --- Conditional Fields (Depend on user_type) ---
    # Required if user_type is "normal"
    college_name: Optional[str] = None
    
    # Required if user_type is "business"
    business_details: Optional[str] = None 
    selected_plan: Optional[Literal["monthly", "yearly"]] = None 

# 2. The Shape of Data coming IN for Login
class UserLogin(BaseModel):
    # Users can usually login with Email OR Username, but let's stick to Email for Sprint 1
    email: EmailStr
    password: str

# 3. The Shape of Data going OUT (Response)
class TokenResponse(BaseModel):
    access_token: str
    token_type: str
    user_id: str
    username: str  # Useful to send back to the frontend