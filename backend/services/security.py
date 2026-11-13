"""Shared security primitives. Do not log credentials or recovery token values."""
import hashlib
import hmac
import time
from fastapi import HTTPException, Request
from sqlalchemy import update, delete
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from config import SECRET_KEY
from models import RateLimitBucket


def throttle(db: Session, scope: str, subject: str, limit: int, seconds: int):
    key = hmac.new(SECRET_KEY.encode(), f'{scope}:{subject}'.encode(), hashlib.sha256).hexdigest()
    window = int(time.time()) // seconds
    db.execute(delete(RateLimitBucket).where(RateLimitBucket.key == key, RateLimitBucket.window < window - 1))
    values = (RateLimitBucket.key == key, RateLimitBucket.window == window)
    result = db.execute(update(RateLimitBucket).where(*values).values(count=RateLimitBucket.count + 1))
    if result.rowcount == 0:
        try:
            with db.begin_nested():
                db.add(RateLimitBucket(key=key, window=window, count=1))
                db.flush()
        except IntegrityError:
            db.execute(update(RateLimitBucket).where(*values).values(count=RateLimitBucket.count + 1))
    count = db.query(RateLimitBucket.count).filter(*values).scalar()
    db.commit()  # Limits persist even if subsequent authentication fails.
    if count > limit:
        raise HTTPException(429, 'Too many attempts. Please try again later.', headers={'Retry-After': str(seconds)})


def client_ip(request: Request):
    # Do not trust client-supplied forwarded headers. Configure the ASGI trusted proxy explicitly.
    return request.client.host if request.client else 'unknown'
