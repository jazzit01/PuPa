from fastapi import APIRouter, HTTPException, Depends, status
from sqlalchemy.orm import Session
from passlib.context import CryptContext
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy import or_ 
# We will use a simple "Fake" token strategy for Sprint 3 to keep moving fast.
# In Sprint 4, we will do real JWT decoding.

from database import get_db
from models import User
from schemas.auth_schema import UserSignup, UserLogin, TokenResponse

router = APIRouter(prefix="/auth", tags=["Authentication"])

# Security Setup
pwd_context = CryptContext(schemes=["argon2"], deprecated="auto")
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="auth/login") # Tells FastAPI where to get tokens

def get_password_hash(password):
    return pwd_context.hash(password)

def verify_password(plain_password, hashed_password):
    return pwd_context.verify(plain_password, hashed_password)

# --- SECURITY GATE (DEPENDENCY) ---
# This function takes the token from the App, finds the User, and returns the User object.
async def get_current_user(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)):
    # TOKEN FORMAT: "user_123_token" (Simple logic from our login endpoint)
    try:
        # Extract ID from our simple token string "user_{id}_token"
        user_id = int(token.split("_")[1])
        user = db.query(User).filter(User.id == user_id).first()
        if user is None:
            raise HTTPException(status_code=401, detail="User not found")
        return user
    except:
        raise HTTPException(status_code=401, detail="Invalid authentication credentials")


# --- NEW: USERNAME CHECKER ---
@router.get("/check/{username}")
async def check_username(username: str, db: Session = Depends(get_db)):
    # Query database specifically for this username
    user = db.query(User).filter(User.username == username).first()
    # Return True if user is None (Available), False if user exists (Taken)
    return {"available": user is None}

# 1. SIGN UP
@router.post("/signup", response_model=dict)
async def sign_up(user: UserSignup, db: Session = Depends(get_db)):
    if db.query(User).filter(User.email == user.email).first():
        raise HTTPException(status_code=400, detail="Email already registered")
    if db.query(User).filter(User.username == user.username).first():
        raise HTTPException(status_code=400, detail="Username already taken")

    if user.user_type == "partner":
        if not user.partner_details:
             raise HTTPException(status_code=400, detail="Partner details required")
        if not user.selected_plan: 
             raise HTTPException(status_code=400, detail="Select a plan")

    new_user = User(
        email=user.email,
        username=user.username,
        full_name=user.full_name,
        password_hash=get_password_hash(user.password),
        dob=user.dob,
        gender=user.gender,
        user_type=user.user_type,
        college_name=user.college_name,
        partner_details=user.partner_details,
        address=user.address,
        latitude=user.latitude,
        longitude=user.longitude,
        selected_plan=user.selected_plan,
        is_verified_partner=False
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)
    return {"message": "User created successfully", "username": new_user.username}

# 2. LOGIN (Username OR Email)
@router.post("/login", response_model=TokenResponse)
async def login(user: UserLogin, db: Session = Depends(get_db)):
    
    # Check if input matches Email OR Username
    db_user = db.query(User).filter(
        or_(
            User.email == user.identifier,
            User.username == user.identifier
        )
    ).first()

    if not db_user:
        raise HTTPException(status_code=400, detail="Invalid credentials")
    
    if not verify_password(user.password, db_user.password_hash):
        raise HTTPException(status_code=400, detail="Invalid credentials")

    return {
        "access_token": f"user_{db_user.id}_token", 
        "token_type": "bearer",
        "user_id": str(db_user.id),
        "username": db_user.username
    }