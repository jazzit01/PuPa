from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy.orm import Session
from passlib.context import CryptContext

from database import get_db
from models import User
from schemas.auth_schema import UserSignup, UserLogin, TokenResponse

router = APIRouter(prefix="/auth", tags=["Authentication"])

# Security: Argon2
pwd_context = CryptContext(schemes=["argon2"], deprecated="auto")

def get_password_hash(password):
    return pwd_context.hash(password)

@router.post("/signup", response_model=dict)
async def sign_up(user: UserSignup, db: Session = Depends(get_db)):
    
    # A. Check duplicates (Email/Username)
    if db.query(User).filter(User.email == user.email).first():
        raise HTTPException(status_code=400, detail="Email already registered")
    if db.query(User).filter(User.username == user.username).first():
        raise HTTPException(status_code=400, detail="Username already taken")

    # B. Logic Checks
    if user.user_type == "normal" and not user.college_name:
        raise HTTPException(status_code=400, detail="College name is required for students.")
    
    # --- REFACTORED LOGIC FOR PARTNERS ---
    if user.user_type == "partner":
        if not user.partner_details:
            raise HTTPException(status_code=400, detail="Partner details are required.")
        if not user.selected_plan:
            raise HTTPException(status_code=400, detail="Please select a subscription plan.")
 
    # --- REFACTORED LOGIC FOR PARTNERS ---
    if user.user_type == "partner":
        if not user.partner_details:
            raise HTTPException(status_code=400, detail="Partner details are required.")
        
        # EXCEPTION: If they selected 'free_tier' (College), we allow it.
        # Otherwise, they must have monthly/yearly.
        if not user.selected_plan:
             raise HTTPException(status_code=400, detail="Please select a subscription plan.")
        
    # C. Create User
    new_user = User(
        email=user.email,
        username=user.username,
        full_name=user.full_name,
        password_hash=get_password_hash(user.password),
        dob=user.dob,
        gender=user.gender,
        user_type=user.user_type,
        college_name=user.college_name,
        address=user.address,
        latitude=user.latitude,
        longitude=user.longitude,
        
        # --- NEW FIELD NAMES ---
        partner_details=user.partner_details,
        selected_plan=user.selected_plan,
        is_verified_partner=False 
    )

    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    return {"message": "User created successfully", "username": new_user.username}

@router.post("/login", response_model=TokenResponse)
async def login(user: UserLogin, db: Session = Depends(get_db)):
    # Placeholder for Login Logic
    return {
        "access_token": "fake_token", 
        "token_type": "bearer",
        "user_id": "1",
        "username": "test"
    }