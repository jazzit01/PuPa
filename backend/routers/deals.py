from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import re
import secrets

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import exists, func, or_, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

import config
from database import get_db
from models import City, Deal, DealClaim, DealGroup, DealGroupMember, Notification, User
from routers.auth import get_current_user
from services.geo import EARTH_RADIUS_KM, distance_fraction, within_km
from services.policy import blocked_clause

router = APIRouter(prefix='/deals', tags=['Deals'])


class Coordinates(BaseModel):
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)


class DealCreate(Coordinates):
    title: str = Field(min_length=3, max_length=100)
    discount_label: str = Field(min_length=2, max_length=40)
    radius_km: float = Field(gt=0, le=10)
    expires_at: datetime
    max_claims: int = Field(ge=1, le=10000)
    squad_size: int = Field(default=1, ge=1, le=3)

    @field_validator('title', 'discount_label', mode='before')
    @classmethod
    def trim(cls, value):
        return value.strip() if isinstance(value, str) else value


class RedeemInput(BaseModel):
    qr_token: str = Field(min_length=20, max_length=96)


def verified_business(user: User = Depends(get_current_user)):
    if user.user_type != 'partner' or not user.is_verified_partner or not user.is_active:
        raise HTTPException(403, 'Verified business required')
    return user


def utc(value):
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


def open_deal(now):
    return (Deal.status == 'active', Deal.expires_at > now,
            exists(select(City.id).where(City.id == Deal.city_id, City.is_active == True)),
            exists(select(User.id).where(User.id == Deal.business_id, User.is_active == True,
                                        User.user_type == 'partner', User.is_verified_partner == True)))


def boost_flag():
    return or_(Deal.is_boosted == True, Deal.is_test_boosted == True) if config.PAYU_ENV == 'test' else Deal.is_boosted


def nearby_deals(db, user, latitude, longitude, radius_km, now):
    return db.query(Deal).filter(*open_deal(now), Deal.claims_count < Deal.max_claims,
                                 ~blocked_clause(user.id, Deal.business_id),
                                 within_km(Deal.latitude, Deal.longitude, latitude, longitude, radius_km)
                                 ).order_by(boost_flag().desc(),
                                            distance_fraction(Deal.latitude, Deal.longitude, latitude, longitude), Deal.id.desc())


def pack_deal(deal, *, redeemed_count=None):
    row = {'id': deal.id, 'title': deal.title, 'discount_label': deal.discount_label,
           'city_id': deal.city_id, 'radius_km': deal.radius_km, 'expires_at': utc(deal.expires_at),
           'max_claims': deal.max_claims, 'squad_size': deal.squad_size, 'claims_count': deal.claims_count, 'is_boosted': deal.is_boosted or (config.PAYU_ENV == 'test' and deal.is_test_boosted),
           'status': 'expired' if deal.status == 'active' and utc(deal.expires_at) <= datetime.now(timezone.utc) else deal.status}
    if redeemed_count is not None:
        row['redeemed_count'] = redeemed_count
    return row


@router.get('/nearby')
def nearby(lat: float = Query(ge=-90, le=90), lng: float = Query(ge=-180, le=180),
           radius_km: float = Query(5, gt=0, le=50), db: Session = Depends(get_db),
           user: User = Depends(get_current_user)):
    return [pack_deal(deal) for deal in nearby_deals(db, user, lat, lng, radius_km, datetime.now(timezone.utc)).limit(30)]


@router.post('', status_code=201)
def create(payload: DealCreate, db: Session = Depends(get_db), user: User = Depends(verified_business)):
    now = datetime.now(timezone.utc)
    if payload.max_claims < payload.squad_size:
        raise HTTPException(422, 'Claim limit must fit one squad')
    if payload.expires_at.tzinfo is None or not now < payload.expires_at <= now + timedelta(days=7):
        raise HTTPException(422, 'Choose an expiry in the next seven days')
    lat, lng = payload.latitude, payload.longitude
    city = db.query(City).filter(within_km(City.center_lat, City.center_lng, lat, lng, 50)).order_by(
        distance_fraction(City.center_lat, City.center_lng, lat, lng), City.id).first()
    if not city or not city.is_active:
        raise HTTPException(422, 'Deals are unavailable in this area')
    deal = Deal(business_id=user.id, city_id=city.id, **payload.model_dump())
    db.add(deal)
    db.commit()
    return pack_deal(deal, redeemed_count=0)


@router.get('/mine')
def my_deals(db: Session = Depends(get_db), user: User = Depends(verified_business)):
    redeemed = select(func.count(DealClaim.id)).where(
        DealClaim.deal_id == Deal.id, DealClaim.redeemed_at.is_not(None)).correlate(Deal).scalar_subquery()
    rows = db.query(Deal, redeemed).filter(Deal.business_id == user.id).order_by(Deal.id.desc()).limit(100)
    return [pack_deal(deal, redeemed_count=count) for deal, count in rows]


def token_signature(nonce):
    return hmac.new(config.SECRET_KEY.encode(), f'wson-deal-v1:{nonce}'.encode(), hashlib.sha256).hexdigest()[:32]


def make_qr_token():
    nonce = secrets.token_urlsafe(18)
    return f'wd1.{nonce}.{token_signature(nonce)}'


def valid_qr_token(token):
    parts = token.split('.')
    return bool(re.fullmatch(r'wd1\.[A-Za-z0-9_-]{24}\.[a-f0-9]{32}', token)) and hmac.compare_digest(token_signature(parts[1]), parts[2])


def pass_data(claim, deal):
    expired = deal.status != 'active' or utc(deal.expires_at) <= datetime.now(timezone.utc)
    return {'id': claim.id, 'deal_id': deal.id, 'title': deal.title, 'discount_label': deal.discount_label,
            'qr_token': claim.qr_token if not claim.redeemed_at and not expired else None,
            'claimed_at': utc(claim.claimed_at), 'redeemed_at': utc(claim.redeemed_at) if claim.redeemed_at else None,
            'expires_at': utc(deal.expires_at), 'expired': expired}


@router.get('/wallet')
def wallet(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return [pass_data(claim, deal) for claim, deal in db.query(DealClaim, Deal).join(Deal).filter(
        DealClaim.user_id == user.id).order_by(DealClaim.id.desc()).limit(100)]


@router.post('/{deal_id}/claim', status_code=201)
def claim(deal_id: int, location: Coordinates, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    if user.user_type != 'normal':
        raise HTTPException(403, 'Student account required')
    existing = db.query(DealClaim).filter_by(deal_id=deal_id, user_id=user.id).first()
    if existing:
        return pass_data(existing, db.get(Deal, deal_id))
    now = datetime.now(timezone.utc)
    # Search from the user's location and compare against the venue radius in SQL.
    separation = distance_fraction(Deal.latitude, Deal.longitude, location.latitude, location.longitude)
    result = db.execute(update(Deal).where(
        Deal.id == deal_id, Deal.squad_size == 1, *open_deal(now), Deal.claims_count < Deal.max_claims,
        ~blocked_clause(user.id, Deal.business_id),
        separation <= func.pow(func.sin(Deal.radius_km / (2 * EARTH_RADIUS_KM)), 2),
    ).values(claims_count=Deal.claims_count + 1))
    if not result.rowcount:
        existing = db.query(DealClaim).filter_by(deal_id=deal_id, user_id=user.id).first()
        if existing:
            return pass_data(existing, db.get(Deal, deal_id))
        raise HTTPException(409, 'Deal unavailable or outside range')
    business_id = db.query(Deal.business_id).filter_by(id=deal_id).scalar()
    row = DealClaim(deal_id=deal_id, user_id=user.id, qr_token=make_qr_token())
    db.add(row)
    db.add(Notification(type='deal_claimed', receiver_id=business_id, sender_id=user.id))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        existing = db.query(DealClaim).filter_by(deal_id=deal_id, user_id=user.id).first()
        if not existing:
            raise
        row = existing
    return pass_data(row, db.get(Deal, deal_id))


@router.post('/redeem')
def redeem(payload: RedeemInput, db: Session = Depends(get_db), user: User = Depends(verified_business)):
    if not valid_qr_token(payload.qr_token):
        raise HTTPException(404, 'Pass not found')
    now = datetime.now(timezone.utc)
    row = db.query(DealClaim, Deal).join(Deal).filter(DealClaim.qr_token == payload.qr_token,
                                                    Deal.business_id == user.id).first()
    if not row:
        raise HTTPException(404, 'Pass not found')
    claim_row, deal = row
    result = db.execute(update(DealClaim).where(
        DealClaim.id == claim_row.id, DealClaim.redeemed_at.is_(None),
        exists(select(Deal.id).where(Deal.id == claim_row.deal_id, Deal.business_id == user.id, *open_deal(now))),
    ).values(redeemed_at=now))
    if not result.rowcount:
        raise HTTPException(409, 'Pass used or expired')
    db.add(Notification(type='deal_redeemed', receiver_id=claim_row.user_id, sender_id=user.id))
    db.commit()
    return {'status': 'redeemed', 'title': deal.title, 'redeemed_at': now}

class GroupInput(Coordinates):
    invite_code: str | None = Field(default=None, max_length=32)


def group_status(db, group, deal, user_id):
    count = db.query(DealGroupMember).filter_by(code=group.code).count()
    claim = db.query(DealClaim).filter_by(deal_id=deal.id, user_id=user_id).first() if group.unlocked else None
    return {'invite_code': group.code, 'joined': count, 'squad_size': deal.squad_size,
            'pass': pass_data(claim, deal) if claim else None}


@router.get('/{deal_id}/squad')
def get_group(deal_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    member = db.get(DealGroupMember, (deal_id, user.id))
    if not member:
        raise HTTPException(404, 'Squad not found')
    return group_status(db, db.get(DealGroup, member.code), db.get(Deal, deal_id), user.id)


@router.post('/{deal_id}/squad')
def join_group(deal_id: int, payload: GroupInput, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    if user.user_type != 'normal':
        raise HTTPException(403, 'Student account required')
    now = datetime.now(timezone.utc)
    # Serialize membership and stock changes on this deal in PostgreSQL.
    deal = db.query(Deal).filter(Deal.id == deal_id, Deal.squad_size > 1, *open_deal(now),
        ~blocked_clause(user.id, Deal.business_id)).with_for_update().first()
    if not deal:
        raise HTTPException(404, 'Squad deal unavailable')
    existing = db.get(DealGroupMember, (deal_id, user.id))
    if existing:
        if payload.invite_code and existing.code != payload.invite_code:
            raise HTTPException(409, 'Already in a squad for this deal')
        return group_status(db, db.get(DealGroup, existing.code), deal, user.id)
    import math
    separation = distance_fraction(deal.latitude, deal.longitude, payload.latitude, payload.longitude, math)
    if separation > math.sin(deal.radius_km / (2 * EARTH_RADIUS_KM)) ** 2:
        raise HTTPException(409, 'Deal unavailable or outside range')
    if deal.max_claims - deal.claims_count < deal.squad_size:
        raise HTTPException(409, 'Not enough passes left')
    group = db.get(DealGroup, payload.invite_code) if payload.invite_code else None
    if payload.invite_code and (not group or group.deal_id != deal_id or group.unlocked):
        raise HTTPException(404, 'Invite unavailable')
    if not group:
        group = DealGroup(code=secrets.token_urlsafe(16), deal_id=deal_id)
        db.add(group)
        db.flush()
    members = db.query(DealGroupMember.user_id).filter_by(code=group.code).all()
    if members and db.query(User.id).filter(User.id.in_([item.user_id for item in members]),
        or_(User.is_active == False, blocked_clause(user.id, User.id), blocked_clause(deal.business_id, User.id))).first():
        raise HTTPException(409, 'Squad unavailable')
    db.add(DealGroupMember(code=group.code, user_id=user.id, deal_id=deal_id))
    if len(members) + 1 == deal.squad_size:
        deal.claims_count += deal.squad_size
        group.unlocked = True
        for member_id in [item.user_id for item in members] + [user.id]:
            db.add(DealClaim(deal_id=deal_id, user_id=member_id, qr_token=make_qr_token()))
            db.add(Notification(type='deal_claimed', sender_id=member_id, receiver_id=deal.business_id))
            db.add(Notification(type='deal_unlocked', sender_id=deal.business_id, receiver_id=member_id))
    db.commit()
    return group_status(db, group, deal, user.id)
