from services.engagement import record as record_activity
"""Campus and local discovery records, with the same account privacy and block policy."""
from datetime import datetime, timezone
from typing import Literal
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field, HttpUrl, model_validator, field_validator
from sqlalchemy import or_, func
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
import config
from database import get_db
from models import User, CatalogItem, CommunityEntry, CommunityReply, CommunitySave, PlatformConfig, Notification
from routers.auth import get_current_user
from services import payu
from services.policy import basic_post_clause, blocked_clause
from services.security import throttle
from services.geo import GeoFields, GeoFilter, active_city, geo_filter

router = APIRouter(prefix='/community', tags=['Community'])
Kind = Literal['discussion', 'review', 'project', 'collaboration', 'event', 'service', 'opportunity', 'offer']


class EntryInput(GeoFields):
    kind: Kind
    title: str = Field(min_length=3, max_length=140)
    body: str = Field(min_length=1, max_length=6000)
    college_id: int | None = Field(default=None, gt=0)
    category_id: int | None = Field(default=None, gt=0)
    place_id: int | None = Field(default=None, gt=0)
    rating: int | None = Field(default=None, ge=1, le=5)
    starts_at: datetime | None = None
    expires_at: datetime | None = None
    external_url: HttpUrl | None = None
    status: Literal['open', 'closed'] = 'open'

    @field_validator('title', 'body', mode='before')
    @classmethod
    def trim_text(cls, value):
        return value.strip() if isinstance(value, str) else value

    @field_validator('starts_at', 'expires_at')
    @classmethod
    def normalize_time(cls, value):
        if value is not None:
            if value.tzinfo is None: raise ValueError('Choose a date with timezone')
            return value.astimezone(timezone.utc)
        return value

    @model_validator(mode='after')
    def validate_kind(self):
        if self.kind == 'review' and (self.rating is None or self.college_id is None):
            raise ValueError('College reviews need a college and rating from one to five')
        if self.kind != 'review' and self.rating is not None:
            raise ValueError('Ratings are only available for reviews')
        if self.kind == 'event' and self.starts_at is None:
            raise ValueError('Events need a start date and time')
        if self.external_url and self.external_url.scheme != 'https':
            raise ValueError('External links must use HTTPS')
        for value in (self.starts_at, self.expires_at):
            if value and value.tzinfo is None:
                raise ValueError('Dates must include a timezone')
        return self


class ReplyInput(BaseModel):
    body: str = Field(min_length=1, max_length=2000)


def entries_query(db, user):
    return db.query(CommunityEntry).filter(CommunityEntry.is_deleted == False, basic_post_clause(CommunityEntry, user.id))


def require_entry(db, user, entry_id):
    entry = entries_query(db, user).filter(CommunityEntry.id == entry_id).first()
    if not entry:
        raise HTTPException(404, 'Community entry not found')
    return entry


def utc(value):
    if value is None: return None
    return (value.astimezone(timezone.utc) if value.tzinfo else value.replace(tzinfo=timezone.utc)).isoformat()


def pack_entries(entries, db, viewer=None):
    saved = set(row[0] for row in db.query(CommunitySave.entry_id).filter(CommunitySave.user_id == viewer.id, CommunitySave.entry_id.in_([e.id for e in entries])).all()) if viewer else set()
    authors = {u.id: u for u in db.query(User).filter(User.id.in_({entry.user_id for entry in entries})).all()}
    catalog_ids = {value for entry in entries for value in (entry.college_id, entry.category_id, entry.place_id) if value}
    catalog = {row.id: row.name for row in db.query(CatalogItem).filter(CatalogItem.id.in_(catalog_ids)).all()}
    reply_counts = db.query(CommunityReply.entry_id, func.count(CommunityReply.id)).join(User, User.id == CommunityReply.user_id).filter(
        CommunityReply.entry_id.in_([e.id for e in entries]), User.is_active == True)
    if viewer:
        reply_counts = reply_counts.filter(~blocked_clause(viewer.id, User.id))
    counts = dict(reply_counts.group_by(CommunityReply.entry_id).all())
    return [{'id': e.id, 'is_saved': e.id in saved, 'kind': e.kind, 'title': e.title, 'body': e.body, 'college_id': e.college_id,
        'college_name': catalog.get(e.college_id), 'category_id': e.category_id, 'category_name': catalog.get(e.category_id),
        'place_id': e.place_id, 'place_name': catalog.get(e.place_id), 'rating': e.rating,
        'starts_at': utc(e.starts_at), 'expires_at': utc(e.expires_at), 'external_url': e.external_url,
        'city_id': e.city_id, 'campus_id': e.campus_id, 'latitude': e.latitude, 'longitude': e.longitude,
        'status': e.status, 'is_expired': bool(e.expires_at and utc(e.expires_at) < utc(datetime.now(timezone.utc))), 'created_at': utc(e.created_at), 'reply_count': counts.get(e.id, 0),
        'author': {'id': authors[e.user_id].id, 'username': authors[e.user_id].username,
            'full_name': authors[e.user_id].full_name, 'is_verified_partner': authors[e.user_id].is_verified_partner}}
        for e in entries]


@router.get('/config')
def public_config(db: Session = Depends(get_db)):
    row = db.get(PlatformConfig, 1)
    billing_live = config.PAYU_ENV == 'live' and payu.checkout_available() and any(
        payu.price(plan) is not None for plan in ('business_pro', 'flash_boost')
    )
    return {'brand': 'WSON', 'introductory_registration_free': True, 'billing_enabled': billing_live,
        'community_posting_enabled': row.community_posting_enabled if row else True,
        'banner_message': row.banner_message if row else ''}


@router.get('/catalog')
def catalog(kind: Literal['college', 'category', 'place'] | None = None, q: str = Query('', max_length=100),
    db: Session = Depends(get_db)):
    query = db.query(CatalogItem).filter(CatalogItem.is_active == True)
    if kind: query = query.filter(CatalogItem.kind == kind)
    if q: query = query.filter(CatalogItem.name.ilike(f'%{q}%'))
    return [{'id': row.id, 'kind': row.kind, 'name': row.name, 'description': row.description}
        for row in query.order_by(CatalogItem.name).limit(100).all()]


@router.get('/entries')
def entries(author_id: int | None = Query(None, gt=0), kind: Kind | None = None, college_id: int | None = Query(None, gt=0), category_id: int | None = Query(None, gt=0),
    place_id: int | None = Query(None, gt=0), q: str = Query('', max_length=100), before_id: int | None = Query(None, gt=0),
    saved_only: bool = False, limit: int = Query(30, ge=1, le=50), db: Session = Depends(get_db), user: User = Depends(get_current_user), geo: GeoFilter = Depends(geo_filter)):
    query = geo.apply(entries_query(db, user), CommunityEntry)
    if saved_only: query = query.filter(CommunityEntry.id.in_(db.query(CommunitySave.entry_id).filter(CommunitySave.user_id == user.id)))
    if author_id: query = query.filter(CommunityEntry.user_id == author_id)
    if kind: query = query.filter(CommunityEntry.kind == kind)
    if college_id: query = query.filter(CommunityEntry.college_id == college_id)
    if category_id: query = query.filter(CommunityEntry.category_id == category_id)
    if place_id: query = query.filter(CommunityEntry.place_id == place_id)
    if before_id: query = query.filter(CommunityEntry.id < before_id)
    if q: query = query.filter(or_(CommunityEntry.title.ilike(f'%{q}%'), CommunityEntry.body.ilike(f'%{q}%')))
    rows = query.order_by(CommunityEntry.id.desc()).limit(limit).all()
    return pack_entries(rows, db, user)


@router.get('/entries/{entry_id}')
def entry(entry_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return pack_entries([require_entry(db, user, entry_id)], db, user)[0]


def validate_entry(db, user, payload):
    settings = db.get(PlatformConfig, 1)
    if settings and not settings.community_posting_enabled:
        raise HTTPException(403, 'Community publishing is temporarily paused')
    if payload.kind == 'offer' and user.user_type != 'partner':
        raise HTTPException(403, 'Offers require a business or college account')
    for key, kind in (('college_id', 'college'), ('category_id', 'category'), ('place_id', 'place')):
        value = getattr(payload, key)
        if value:
            item = db.get(CatalogItem, value)
            if not item or item.kind != kind or not item.is_active:
                raise HTTPException(422, f'Choose an active {kind}')
    if payload.expires_at and payload.status == 'open' and payload.expires_at <= datetime.now(timezone.utc):
        raise HTTPException(422, 'Open listings need a future expiry')
    active_city(db, payload.city_id)
    omitted = {'external_url'} | ({'city_id', 'campus_id', 'latitude', 'longitude'} - payload.model_fields_set)
    return {**payload.model_dump(exclude=omitted), 'external_url': str(payload.external_url) if payload.external_url else None}


@router.post('/entries', status_code=201)
def create(payload: EntryInput, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    throttle(db, 'community-create', str(user.id), 60, 3600)
    values = validate_entry(db, user, payload)
    if payload.kind == 'review' and db.query(CommunityEntry).filter(CommunityEntry.user_id == user.id,
        CommunityEntry.college_id == payload.college_id, CommunityEntry.kind == 'review', CommunityEntry.is_deleted == False).first():
        raise HTTPException(409, 'Edit your existing review for this college')
    values.setdefault('city_id', user.city_id or 'pune')
    record = CommunityEntry(user_id=user.id, **values)
    db.add(record)
    try: db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, 'This review already exists')
    return pack_entries([record], db, user)[0]


@router.put('/entries/{entry_id}')
def update_entry(entry_id: int, payload: EntryInput, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    record = require_entry(db, user, entry_id)
    if record.user_id != user.id:
        raise HTTPException(403, 'Only the author can edit this entry')
    # Kind/college are immutable to preserve review uniqueness and identity.
    if record.kind != payload.kind or record.college_id != payload.college_id:
        raise HTTPException(422, 'Kind and college cannot be changed')
    for name, value in validate_entry(db, user, payload).items():
        setattr(record, name, value)
    db.commit()
    return pack_entries([record], db, user)[0]


@router.delete('/entries/{entry_id}')
def remove_entry(entry_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    record = db.get(CommunityEntry, entry_id)
    if not record or record.user_id != user.id:
        raise HTTPException(404, 'Entry not found')
    record.is_deleted = True
    db.commit()
    return {'status': 'removed'}


@router.get('/entries/{entry_id}/replies')
def replies(entry_id: int, before_id: int | None = Query(None, gt=0), limit: int = Query(50, ge=1, le=100),
    db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    require_entry(db, user, entry_id)
    query = db.query(CommunityReply, User).join(User, User.id == CommunityReply.user_id).filter(
        CommunityReply.entry_id == entry_id, User.is_active == True, ~blocked_clause(user.id, User.id))
    if before_id: query = query.filter(CommunityReply.id < before_id)
    return [{'id': reply.id, 'body': reply.body, 'created_at': reply.created_at,
        'author': {'id': author.id, 'username': author.username}} for reply, author in query.order_by(CommunityReply.id.desc()).limit(limit).all()]


@router.post('/entries/{entry_id}/replies', status_code=201)
def reply(entry_id: int, payload: ReplyInput, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    record = require_entry(db, user, entry_id)
    if record.status != 'open' or (record.expires_at and utc(record.expires_at) <= utc(datetime.now(timezone.utc))):
        raise HTTPException(409, 'This discussion is closed')
    settings = db.get(PlatformConfig, 1)
    if settings and not settings.community_posting_enabled:
        raise HTTPException(403, 'Community publishing is temporarily paused')
    throttle(db, 'community-reply', str(user.id), 120, 3600)
    row = CommunityReply(entry_id=entry_id, user_id=user.id, body=payload.body)
    db.add(row)
    if record.user_id != user.id:
        db.add(Notification(type='community_reply', receiver_id=record.user_id, sender_id=user.id, entry_id=record.id))
    record_activity(db, user.id, 'reply')
    db.commit()
    return {'id': row.id}


@router.delete('/replies/{reply_id}')
def remove_reply(reply_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    row = db.get(CommunityReply, reply_id)
    if not row:
        raise HTTPException(404, 'Reply not found')
    record = require_entry(db, user, row.entry_id)
    if user.id not in {row.user_id, record.user_id}:
        raise HTTPException(403, 'Only the author or discussion owner can remove this reply')
    db.delete(row); db.commit()
    return {'status': 'removed'}


@router.put('/entries/{entry_id}/save')
def save_entry(entry_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    require_entry(db, user, entry_id)
    if not db.get(CommunitySave, (user.id, entry_id)):
        db.add(CommunitySave(user_id=user.id, entry_id=entry_id))
        record_activity(db, user.id, 'save')
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            # Concurrent saves are idempotent; do not suppress other failures.
            if not db.get(CommunitySave, (user.id, entry_id)):
                raise
    return {'is_saved': True}


@router.delete('/entries/{entry_id}/save')
def unsave_entry(entry_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    # Allow removal after privacy changes without disclosing entry existence.
    db.query(CommunitySave).filter(CommunitySave.user_id == user.id, CommunitySave.entry_id == entry_id).delete()
    db.commit()
    return {'is_saved': False}


@router.get('/highlights')
def highlights(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    """Real recent campus records; no fabricated rankings or expired promotions."""
    from datetime import timedelta
    college = db.query(CatalogItem).filter(CatalogItem.kind == 'college', CatalogItem.is_active == True,
        func.lower(CatalogItem.name) == (user.college_name or '').lower()).first()
    query = entries_query(db, user).filter(CommunityEntry.status == 'open',
        or_(CommunityEntry.expires_at == None, CommunityEntry.expires_at > datetime.now(timezone.utc)))
    if college:
        query = query.filter(CommunityEntry.college_id == college.id)
    discussions = query.filter(CommunityEntry.kind == 'discussion',
        CommunityEntry.created_at >= datetime.now(timezone.utc) - timedelta(days=1)).order_by(CommunityEntry.id.desc()).limit(3).all()
    useful = query.filter(CommunityEntry.kind.in_(['event', 'project', 'collaboration', 'opportunity']),
        or_(CommunityEntry.kind != 'event', CommunityEntry.starts_at >= datetime.now(timezone.utc))).order_by(CommunityEntry.id.desc()).limit(3).all()
    return {'college_name': college.name if college else None,
        'discussions': pack_entries(discussions, db, user), 'useful': pack_entries(useful, db, user)}
