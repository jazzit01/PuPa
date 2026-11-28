"""Shared security primitives. Do not log credentials or recovery token values."""
import hashlib
import hmac
import time
from fastapi import HTTPException, Request
from sqlalchemy import update, delete
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
import ipaddress
from config import SECRET_KEY, TRUSTED_PROXY_HOPS
from models import RateLimitBucket


def _bucket(scope: str, subject: str, seconds: int):
    key = hmac.new(SECRET_KEY.encode(), f'{scope}:{subject}'.encode(), hashlib.sha256).hexdigest()
    return key, int(time.time()) // seconds


def throttle_exceeded(db: Session, scope: str, subject: str, limit: int, seconds: int) -> bool:
    """Read-only check: has this subject already reached its limit in the current window?"""
    key, window = _bucket(scope, subject, seconds)
    count = db.query(RateLimitBucket.count).filter(RateLimitBucket.key == key, RateLimitBucket.window == window).scalar()
    return (count or 0) >= limit


def throttle(db: Session, scope: str, subject: str, limit: int, seconds: int):
    key, window = _bucket(scope, subject, seconds)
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
    """Best-effort client address for rate limiting.

    Forwarded headers are client-controllable, so they are ignored unless the operator sets
    TRUSTED_PROXY_HOPS to the exact number of proxies in front of the API. Each trusted proxy
    appends one address, so the client is the Nth entry from the right of X-Forwarded-For.
    """
    peer = request.client.host if request.client else 'unknown'
    if TRUSTED_PROXY_HOPS <= 0:
        return peer
    chain = [part.strip() for part in request.headers.get('x-forwarded-for', '').split(',') if part.strip()]
    if len(chain) < TRUSTED_PROXY_HOPS:
        return peer
    candidate = chain[-TRUSTED_PROXY_HOPS]
    try:
        return str(ipaddress.ip_address(candidate))
    except ValueError:
        return peer
