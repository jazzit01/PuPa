from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy.orm import Session
from passlib.context import CryptContext
from pydantic import BaseModel

from database import get_db
from models import User
from schemas.auth_schema import UserSignup, UserLogin, TokenResponse

router = APIRouter(prefix="/auth", tags=["Authentication"])

# Security: Argon2 Hashing
pwd_context = CryptContext(schemes=["argon2"], deprecated="auto")

def get_password_hash(password):
    return pwd_context.hash(password)

def verify_password(plain_password, hashed_password):
    return pwd_context.verify(plain_password, hashed_password)

# 1. SIGN UP (Create User)
@router.post("/signup", response_model=dict)
async def sign_up(user: UserSignup, db: Session = Depends(get_db)):
    
    # Check Duplicates
    if db.query(User).filter(User.email == user.email).first():
        raise HTTPException(status_code=400, detail="Email already registered")
    if db.query(User).filter(User.username == user.username).first():
        raise HTTPException(status_code=400, detail="Username already taken")

    # Check Logic
    if user.user_type == "partner":
        if not user.partner_details:
             raise HTTPException(status_code=400, detail="Partner details required")
        # Check Plan (Allow free_tier for Colleges)
        if not user.selected_plan: 
             raise HTTPException(status_code=400, detail="Select a plan")

    # Create User
    new_user = User(
        email=user.email,
        username=user.username,
        full_name=user.full_name,
        password_hash=get_password_hash(user.password), # Secure Hash
        dob=user.dob,
        gender=user.gender,
        user_type=user.user_type,
        
        # Specifics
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

# 2. LOGIN (Real Verification)
@router.post("/login", response_model=TokenResponse)
async def login(user: UserLogin, db: Session = Depends(get_db)):
    
    # A. Find user by email
    db_user = db.query(User).filter(User.email == user.email).first()
    if not db_user:
        raise HTTPException(status_code=400, detail="Invalid email or password")

    # B. Verify Password (The Critical Check)
    if not verify_password(user.password, db_user.password_hash):
        raise HTTPException(status_code=400, detail="Invalid email or password")

    # C. Return Success Token
    return {
        "access_token": f"user_{db_user.id}_token", 
        "token_type": "bearer",
        "user_id": str(db_user.id),
        "username": db_user.username
    }