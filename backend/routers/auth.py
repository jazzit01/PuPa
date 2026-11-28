from fastapi import APIRouter, Depends, HTTPException, status, Request, BackgroundTasks
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
from sqlalchemy import or_, func, update
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
import bcrypt
from datetime import timedelta, datetime, date, timezone
import hashlib
import secrets
import logging
import config
import jwt
from jwt import PyJWTError as JWTError
from typing import Optional

from database import get_db
from config import SECRET_KEY, ALGORITHM, ACCESS_TOKEN_EXPIRE_MINUTES
from models import User, PasswordReset
from schemas.auth_schema import UserSignup, TokenResponse, ForgotPasswordReset, RecoveryRequest
from services.security import throttle, throttle_exceeded, client_ip

LOGIN_FAILURE_LIMIT = 10
LOGIN_FAILURE_WINDOW_SECONDS = 900
from services.mail import send_recovery_email

# Ensure this matches the route prefix below
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="auth/token")

router = APIRouter(prefix="/auth", tags=["Auth"])

# --- HELPERS ---
def get_password_hash(password):
    encoded = password.encode("utf-8")
    if not 8 <= len(encoded) <= 72:
        raise HTTPException(status_code=422, detail="Password must be 8 to 72 UTF-8 bytes")
    return bcrypt.hashpw(encoded, bcrypt.gensalt()).decode("ascii")

def verify_password(plain_password, hashed_password):
    try:
        return bcrypt.checkpw(plain_password.encode("utf-8"), hashed_password.encode("ascii"))
    except (ValueError, UnicodeError):
        return False

def create_access_token(data: dict, expires_delta: Optional[timedelta] = None):
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + (expires_delta if expires_delta else timedelta(minutes=15))
    to_encode.update({"exp": expire, "iat": datetime.now(timezone.utc), "type": "access"})
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)

def get_user_from_token(token: str, db: Session):
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM], options={"require": ["exp", "iat", "sub"]})
        if payload.get("type") != "access" or not payload["sub"].isdigit():
            raise credentials_exception
        user_id = int(payload["sub"])
    except (JWTError, ValueError, TypeError, AttributeError):
        raise credentials_exception

    user = db.query(User).populate_existing().filter(User.id == user_id).first()
    if user is None or not user.is_active or payload.get("ver") != user.session_version:
        raise credentials_exception
    return user

async def get_current_user(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)):
    return get_user_from_token(token, db)

# --- ENDPOINTS ---

@router.post("/signup")
async def signup(user: UserSignup, request: Request, db: Session = Depends(get_db)):
    if config.APP_ENV == 'staging' and not config.STAGING_SIGNUP_ENABLED:
        raise HTTPException(403, 'Staging registration is invite-only. Use an assigned test account.')
    throttle(db, "signup", client_ip(request), 20, 3600)
    if db.query(User).filter(func.lower(User.username) == user.username.lower()).first():
        raise HTTPException(status_code=400, detail="Username already taken")
    if db.query(User).filter(func.lower(User.email) == user.email.lower()).first():
        raise HTTPException(status_code=400, detail="Email already registered")
    
    hashed_password = get_password_hash(user.password)
    
    new_user = User(
        registered_on=datetime.now(timezone.utc).date(),
        username=user.username,
        email=user.email,
        password_hash=hashed_password,
        full_name=user.full_name,
        dob=date.fromisoformat(user.dob),
        gender=user.gender,
        user_type=user.user_type,
        college_name=user.college_name,
        partner_details=user.partner_details,
        selected_plan="free_tier" if user.user_type == "partner" else None,
        address=user.address,
        latitude=user.latitude,
        longitude=user.longitude
    )
    
    db.add(new_user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Username or email is already registered")
    db.refresh(new_user)
    return {"status": "User created successfully"}

@router.post("/token", response_model=TokenResponse)
async def login_for_access_token(request: Request, form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    throttle(db, "login", client_ip(request), 30, 900)
    identity = form_data.username.strip().lower()
    # Per-account failure limit stops password guessing that rotates across many addresses.
    if throttle_exceeded(db, "login-failure", identity, LOGIN_FAILURE_LIMIT, LOGIN_FAILURE_WINDOW_SECONDS):
        raise HTTPException(429, "Too many attempts. Please try again later.",
                            headers={"Retry-After": str(LOGIN_FAILURE_WINDOW_SECONDS)})
    user = db.query(User).filter(
        or_(func.lower(User.username) == identity, func.lower(User.email) == identity)
    ).first()
    if not user or not user.is_active or not verify_password(form_data.password, user.password_hash):
        throttle(db, "login-failure", identity, LOGIN_FAILURE_LIMIT, LOGIN_FAILURE_WINDOW_SECONDS)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    access_token_expires = timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = create_access_token(data={"sub": str(user.id), "ver": user.session_version}, expires_delta=access_token_expires)
    
    return {
        "access_token": access_token, 
        "token_type": "bearer",
        "user": {
            "user_id": user.id,
            "username": user.username,
            "email": user.email,
            "full_name": user.full_name
        }
    }

@router.get("/check/{username}")
async def check_username(username: str, request: Request, db: Session = Depends(get_db)):
    throttle(db, "username-check", client_ip(request), 120, 300)
    # Signup rejects case variants, so availability must be case-insensitive too.
    exists = db.query(User.id).filter(func.lower(User.username) == username.strip().lower()).first()
    return {"available": not exists}


def deliver_recovery(address: str, token: str):
    try:
        send_recovery_email(address, token)
    except Exception:
        # Do not include provider errors (which may contain secrets) or recipient/token data.
        logging.getLogger(__name__).error("Recovery email delivery failed")


@router.post("/forgot-password", status_code=202)
async def request_recovery(payload: RecoveryRequest, request: Request, background: BackgroundTasks, db: Session = Depends(get_db)):
    throttle(db, "recovery-ip", client_ip(request), 10, 900)
    if not config.SMTP_HOST or not config.MAIL_FROM:
        raise HTTPException(503, "Password recovery is temporarily unavailable")
    email = payload.email.strip().lower()
    throttle(db, "recovery-address", email, 3, 900)
    user = db.query(User).filter(func.lower(User.email) == email, User.is_active == True).first()
    if user:
        token = secrets.token_urlsafe(32)
        digest = hashlib.sha256(token.encode()).hexdigest()
        # Multiple outstanding codes may exist, but changing the password invalidates all of them.
        db.add(PasswordReset(digest=digest, user_id=user.id,
            expires_at=datetime.now(timezone.utc).replace(tzinfo=None) + timedelta(minutes=15),
            session_version=user.session_version))
        db.commit()
        background.add_task(deliver_recovery, user.email, token)
    return {"message": "If an eligible account exists, a recovery code will be emailed to it."}


@router.post("/reset-password")
async def confirm_recovery(payload: ForgotPasswordReset, request: Request, db: Session = Depends(get_db)):
    throttle(db, "reset-ip", client_ip(request), 20, 900)
    digest = hashlib.sha256(payload.token.encode()).hexdigest()
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    reset = db.query(PasswordReset).filter(PasswordReset.digest == digest).first()
    if not reset or reset.consumed_at or reset.expires_at <= now:
        raise HTTPException(400, "Invalid or expired recovery code")
    password_hash = get_password_hash(payload.new_password)
    consumed = db.execute(update(PasswordReset).where(
        PasswordReset.digest == digest, PasswordReset.consumed_at == None,
        PasswordReset.expires_at > now).values(consumed_at=now))
    changed = db.execute(update(User).where(User.id == reset.user_id,
        User.is_active == True, User.session_version == reset.session_version).values(
        password_hash=password_hash, session_version=User.session_version + 1)) if consumed.rowcount == 1 else None
    if changed is None or changed.rowcount != 1:
        db.rollback()
        raise HTTPException(400, "Invalid or expired recovery code")
    db.commit()
    return {"status": "password_reset"}


@router.post('/logout')
def logout(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    user.session_version += 1
    db.commit()
    return {'status': 'signed_out_all_sessions'}
