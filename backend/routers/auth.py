from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy.orm import Session
from passlib.context import CryptContext

# Import our files
from database import get_db
from models import User
from schemas.auth_schema import UserSignup, UserLogin, TokenResponse

router = APIRouter(prefix="/auth", tags=["Authentication"])

# Security: Password Hasher
pwd_context = CryptContext(schemes=["Argon2"], deprecated="auto")

# Helper: Hash a password
def get_password_hash(password):
    return pwd_context.hash(password)

# 1. Sign Up Endpoint (Real Logic)
@router.post("/signup", response_model=dict)
async def sign_up(user: UserSignup, db: Session = Depends(get_db)):
    
    # A. Check if email already exists
    existing_email = db.query(User).filter(User.email == user.email).first()
    if existing_email:
        raise HTTPException(status_code=400, detail="Email already registered")

    # B. Check if username already exists
    existing_username = db.query(User).filter(User.username == user.username).first()
    if existing_username:
        raise HTTPException(status_code=400, detail="Username already taken")

    # C. Monetization / Logic Checks
    if user.user_type == "normal" and not user.college_name:
        raise HTTPException(status_code=400, detail="College name is required for students.")
    
    if user.user_type == "business":
        if not user.business_details:
            raise HTTPException(status_code=400, detail="Business details are required.")
        if not user.selected_plan:
            raise HTTPException(status_code=400, detail="Please select a subscription plan.")

    # D. Create the New User (The "Insert")
    new_user = User(
        email=user.email,
        username=user.username,
        full_name=user.full_name,
        password_hash=get_password_hash(user.password), # Secure Hash
        dob=user.dob,
        gender=user.gender,
        user_type=user.user_type,
        college_name=user.college_name,
        business_details=user.business_details,
        selected_plan=user.selected_plan,
        # Business accounts are NOT active until they pay (Sprint 2 feature)
        is_verified_business=False 
    )

    # E. Save to Neon Database
    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    return {
        "message": "User created successfully",
        "user_id": new_user.id,
        "username": new_user.username
    }

# 2. Login Endpoint (Placeholder for now)
@router.post("/login", response_model=TokenResponse)
async def login(user: UserLogin, db: Session = Depends(get_db)):
    # We will build the Login Verification in the next step
    return {
        "access_token": "fake_token", 
        "token_type": "bearer",
        "user_id": "1",
        "username": "test"
    }