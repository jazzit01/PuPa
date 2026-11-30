"""Administrative APIs. Role checks and audit writes are enforced on the server."""
import json
from pathlib import Path
from typing import Literal
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field, field_validator
from sqlalchemy.orm import Session
from database import get_db
from models import User, Post, Report, AuditLog
from routers.auth import get_current_user

router = APIRouter(prefix='/admin', tags=['Administration'])


def staff(user: User = Depends(get_current_user)):
    if user.role not in {'admin', 'moderator'}:
        raise HTTPException(403, 'Staff access required')
    return user


def administrator(user: User = Depends(staff)):
    if user.role != 'admin':
        raise HTTPException(403, 'Administrator access required')
    return user


def audit(db, actor, action, target_type, target_id, details):
    db.add(AuditLog(actor_id=actor.id, action=action, target_type=target_type,
        target_id=target_id, details=json.dumps(details, sort_keys=True)))


class Reason(BaseModel):
    reason: str = Field(min_length=3, max_length=1000)

    @field_validator('name', mode='before', check_fields=False)
    @classmethod
    def trim_name(cls, value):
        return value.strip() if isinstance(value, str) else value

    @field_validator('reason')
    @classmethod
    def meaningful_reason(cls, value):
        if len(value.strip()) < 3: raise ValueError('An audit reason is required')
        return value.strip()


class UserStatus(Reason):
    is_active: bool


class Verification(Reason):
    verified: bool


class PostVisibility(Reason):
    hidden: bool


class Resolution(Reason):
    status: Literal['resolved', 'dismissed']


@router.get('', include_in_schema=False)
@router.get('/', include_in_schema=False)
def panel():
    return FileResponse(Path(__file__).resolve().parents[1] / 'admin' / 'index.html', media_type='text/html')


@router.get('/app.js', include_in_schema=False)
def javascript():
    return FileResponse(Path(__file__).resolve().parents[1] / 'admin' / 'app.js', media_type='application/javascript')


@router.get('/style.css', include_in_schema=False)
def stylesheet():
    return FileResponse(Path(__file__).resolve().parents[1] / 'admin' / 'style.css', media_type='text/css')


@router.get('/api/me')
def me(actor: User = Depends(staff)):
    return {'id': actor.id, 'username': actor.username, 'role': actor.role}


@router.get('/api/analytics')
def analytics(db: Session = Depends(get_db), actor: User = Depends(staff)):
    from models import CommunityEntry
    from services.engagement import summary
    from services.media_storage import used_bytes
    import config
    return {'stored_media_bytes': used_bytes(db), 'test_media_budget_bytes': config.MEDIA_DATABASE_LIMIT_BYTES, **summary(db), 'community_entries': db.query(CommunityEntry).filter(CommunityEntry.is_deleted == False).count(), 'users': db.query(User).count(), 'active_users': db.query(User).filter(User.is_active == True).count(),
        'posts': db.query(Post).count(), 'hidden_posts': db.query(Post).filter(Post.is_hidden == True).count(),
        'open_reports': db.query(Report).filter(Report.status == 'open').count(),
        'unverified_businesses': db.query(User).filter(User.user_type == 'partner', User.is_verified_partner == False).count()}


@router.get('/api/users')
def users(q: str = Query('', max_length=100), offset: int = Query(0, ge=0), limit: int = Query(25, ge=1, le=100),
    db: Session = Depends(get_db), actor: User = Depends(staff)):
    query = db.query(User)
    if q:
        query = query.filter(User.username.ilike(f'%{q}%'))
    return {'total': query.count(), 'items': [{'id': u.id, 'username': u.username, 'full_name': u.full_name,
        'user_type': u.user_type, 'role': u.role, 'is_active': u.is_active,
        'is_verified_partner': u.is_verified_partner} for u in query.order_by(User.id).offset(offset).limit(limit).all()]}


@router.patch('/api/users/{user_id}/status')
def status(user_id: int, payload: UserStatus, db: Session = Depends(get_db), actor: User = Depends(administrator)):
    target = db.get(User, user_id)
    if not target:
        raise HTTPException(404, 'User not found')
    if target.id == actor.id or target.role == 'admin':
        raise HTTPException(409, 'Administrator accounts must be managed through the operator CLI')
    before = target.is_active
    target.is_active = payload.is_active
    target.session_version += 1
    audit(db, actor, 'user.status', 'user', user_id, {'before': before, 'after': payload.is_active, 'reason': payload.reason})
    db.commit()
    return {'status': 'updated'}


@router.patch('/api/users/{user_id}/verification')
def verify(user_id: int, payload: Verification, db: Session = Depends(get_db), actor: User = Depends(administrator)):
    target = db.get(User, user_id)
    if not target or target.user_type != 'partner':
        raise HTTPException(404, 'Business or college account not found')
    before = target.is_verified_partner
    target.is_verified_partner = payload.verified
    target.business_review_status = 'approved' if payload.verified else 'rejected'
    audit(db, actor, 'user.verification', 'user', user_id,
        {'before': before, 'after': payload.verified, 'reason': payload.reason})
    db.commit()
    return {'status': 'updated'}


@router.get('/api/reports')
def reports(offset: int = Query(0, ge=0), limit: int = Query(25, ge=1, le=100),
    db: Session = Depends(get_db), actor: User = Depends(staff)):
    query = db.query(Report).filter(Report.status == 'open')
    return {'total': query.count(), 'items': [{'id': r.id, 'reporter_id': r.reporter_id,
        'target_type': r.target_type, 'target_id': r.target_id, 'reason': r.reason, 'status': r.status,
        'created_at': r.created_at} for r in query.order_by(Report.id).offset(offset).limit(limit).all()]}


@router.get('/api/posts/{post_id}')
def review_post(post_id: int, db: Session = Depends(get_db), actor: User = Depends(staff)):
    post = db.get(Post, post_id)
    if not post:
        raise HTTPException(404, 'Post not found')
    audit(db, actor, 'post.review', 'post', post_id, {'purpose': 'moderation'})
    db.commit()
    return {'id': post.id, 'user_id': post.user_id, 'content': post.content, 'hidden': post.is_hidden}


@router.patch('/api/posts/{post_id}/visibility')
def visibility(post_id: int, payload: PostVisibility, db: Session = Depends(get_db), actor: User = Depends(staff)):
    post = db.get(Post, post_id)
    if not post or post.is_deleted:
        raise HTTPException(404, 'Post not found')
    before = post.is_hidden
    post.is_hidden = payload.hidden
    audit(db, actor, 'post.visibility', 'post', post_id,
        {'before': before, 'after': payload.hidden, 'reason': payload.reason})
    db.commit()
    return {'status': 'updated'}


@router.patch('/api/reports/{report_id}')
def resolve(report_id: int, payload: Resolution, db: Session = Depends(get_db), actor: User = Depends(staff)):
    row = db.get(Report, report_id)
    if not row:
        raise HTTPException(404, 'Report not found')
    before = row.status
    row.status = payload.status
    audit(db, actor, 'report.resolve', 'report', report_id,
        {'before': before, 'after': payload.status, 'reason': payload.reason})
    db.commit()
    return {'status': 'updated'}


@router.get('/api/audit')
def logs(offset: int = Query(0, ge=0), limit: int = Query(25, ge=1, le=100),
    db: Session = Depends(get_db), actor: User = Depends(administrator)):
    return {'items': [{'id': r.id, 'actor_id': r.actor_id, 'action': r.action, 'target_type': r.target_type,
        'target_id': r.target_id, 'details': json.loads(r.details), 'created_at': r.created_at}
        for r in db.query(AuditLog).order_by(AuditLog.id.desc()).offset(offset).limit(limit).all()]}


class CatalogInput(Reason):
    model_config = {'extra': 'forbid'}
    kind: Literal['college', 'category', 'place']
    name: str = Field(min_length=3, max_length=120)
    description: str = Field(default='', max_length=500)
    student_email_domain: str | None = Field(default=None, max_length=253)
    is_active: bool = True


class ConfigurationInput(Reason):
    model_config = {'extra': 'forbid'}
    banner_message: str = Field(default='', max_length=240)
    community_posting_enabled: bool = True


class PlanInput(Reason):
    model_config = {'extra': 'forbid'}
    name: str = Field(min_length=3, max_length=100)
    description: str = Field(default='', max_length=500)
    amount_minor: int = Field(ge=0, le=100_000_000)
    interval: Literal['monthly', 'yearly']
    status: Literal['draft', 'archived'] = 'draft'


@router.get('/api/catalog')
def catalog(offset: int = Query(0, ge=0), limit: int = Query(50, ge=1, le=100),
    db: Session = Depends(get_db), actor: User = Depends(administrator)):
    from models import CatalogItem
    query = db.query(CatalogItem)
    return {'total': query.count(), 'items': [{'id': row.id, 'kind': row.kind, 'name': row.name,
        'description': row.description, 'is_active': row.is_active, 'student_email_domain': row.student_email_domain}
        for row in query.order_by(CatalogItem.id).offset(offset).limit(limit).all()]}


def save_catalog(db, actor, payload, item_id=None):
    from models import CatalogItem
    from sqlalchemy import func
    record = db.get(CatalogItem, item_id) if item_id else CatalogItem()
    if not record:
        raise HTTPException(404, 'Catalog item not found')
    name = payload.name.strip()
    if len(name) < 3:
        raise HTTPException(422, 'Provide a catalog name')
    duplicate = db.query(CatalogItem).filter(CatalogItem.kind == payload.kind, func.lower(CatalogItem.name) == name.lower())
    if item_id: duplicate = duplicate.filter(CatalogItem.id != item_id)
    if duplicate.first():
        raise HTTPException(409, 'Catalog name already exists')
    if item_id and record.kind != payload.kind:
        raise HTTPException(422, 'Catalog kind cannot be changed')
    from services.student_verification import academic_domain
    if 'student_email_domain' in payload.model_fields_set:
        domain = (payload.student_email_domain or '').strip().lower() or None
        if domain and (payload.kind != 'college' or not academic_domain(domain)):
            raise HTTPException(422, 'Use a .edu or .ac.in campus domain')
        if domain and db.query(CatalogItem.id).filter(CatalogItem.student_email_domain == domain, CatalogItem.id != item_id).first():
            raise HTTPException(409, 'Domain already assigned')
        record.student_email_domain = domain
    before = {'name': record.name, 'active': record.is_active} if item_id else None
    record.kind = payload.kind; record.name = name; record.description = payload.description; record.is_active = payload.is_active
    db.add(record); db.flush()
    audit(db, actor, 'catalog.update' if item_id else 'catalog.create', 'catalog', record.id,
        {'before': before, 'after': {'name': name, 'active': record.is_active}, 'reason': payload.reason})
    db.commit()
    return {'id': record.id}


@router.post('/api/catalog', status_code=201)
def create_catalog(payload: CatalogInput, db: Session = Depends(get_db), actor: User = Depends(administrator)):
    return save_catalog(db, actor, payload)


@router.put('/api/catalog/{item_id}')
def update_catalog(item_id: int, payload: CatalogInput, db: Session = Depends(get_db), actor: User = Depends(administrator)):
    return save_catalog(db, actor, payload, item_id)


@router.get('/api/config')
def configuration(db: Session = Depends(get_db), actor: User = Depends(administrator)):
    from routers.community import public_config
    return public_config(db)


@router.put('/api/config')
def save_config(payload: ConfigurationInput, db: Session = Depends(get_db), actor: User = Depends(administrator)):
    from models import PlatformConfig
    record = db.get(PlatformConfig, 1)
    if not record: record = PlatformConfig(id=1); db.add(record)
    before = {'banner_message': record.banner_message, 'community_posting_enabled': record.community_posting_enabled}
    record.banner_message = payload.banner_message; record.community_posting_enabled = payload.community_posting_enabled
    audit(db, actor, 'config.update', 'config', 1, {'before': before, 'after': payload.model_dump(exclude={'reason'}), 'reason': payload.reason})
    db.commit()
    return {'status': 'updated', 'introductory_registration_free': True, 'billing_enabled': False}


@router.get('/api/plans')
def plans(db: Session = Depends(get_db), actor: User = Depends(administrator)):
    from models import SubscriptionPlan
    return {'billing_enabled': False, 'items': [{'id': p.id, 'name': p.name, 'description': p.description,
        'amount_minor': p.amount_minor, 'currency': p.currency, 'interval': p.interval, 'status': p.status}
        for p in db.query(SubscriptionPlan).order_by(SubscriptionPlan.id).limit(100).all()]}


def save_plan(db, actor, payload, plan_id=None):
    from models import SubscriptionPlan
    from sqlalchemy import func
    record = db.get(SubscriptionPlan, plan_id) if plan_id else SubscriptionPlan()
    if not record:
        raise HTTPException(404, 'Plan not found')
    duplicate = db.query(SubscriptionPlan).filter(func.lower(SubscriptionPlan.name) == payload.name.strip().lower())
    if plan_id: duplicate = duplicate.filter(SubscriptionPlan.id != plan_id)
    if duplicate.first(): raise HTTPException(409, 'Plan name already exists')
    before = {'status': record.status, 'amount_minor': record.amount_minor} if plan_id else None
    for name, value in payload.model_dump(exclude={'reason'}).items(): setattr(record, name, value)
    record.name = record.name.strip()
    db.add(record); db.flush()
    audit(db, actor, 'plan.update' if plan_id else 'plan.create', 'plan', record.id,
        {'before': before, 'after': payload.model_dump(exclude={'reason'}), 'reason': payload.reason})
    db.commit()
    return {'id': record.id, 'billing_enabled': False}


@router.post('/api/plans', status_code=201)
def create_plan(payload: PlanInput, db: Session = Depends(get_db), actor: User = Depends(administrator)):
    return save_plan(db, actor, payload)


@router.put('/api/plans/{plan_id}')
def update_plan(plan_id: int, payload: PlanInput, db: Session = Depends(get_db), actor: User = Depends(administrator)):
    return save_plan(db, actor, payload, plan_id)


@router.get('/api/entries/{entry_id}')
def review_entry(entry_id: int, db: Session = Depends(get_db), actor: User = Depends(staff)):
    from models import CommunityEntry
    record = db.get(CommunityEntry, entry_id)
    if not record: raise HTTPException(404, 'Entry not found')
    audit(db, actor, 'entry.review', 'entry', entry_id, {'purpose': 'moderation'})
    db.commit()
    return {'id': record.id, 'content': f'{record.title}\n\n{record.body}', 'hidden': record.is_hidden}


@router.patch('/api/entries/{entry_id}/visibility')
def moderate_entry(entry_id: int, payload: PostVisibility, db: Session = Depends(get_db), actor: User = Depends(staff)):
    from models import CommunityEntry
    record = db.get(CommunityEntry, entry_id)
    if not record or record.is_deleted: raise HTTPException(404, 'Entry not found')
    before = record.is_hidden; record.is_hidden = payload.hidden
    audit(db, actor, 'entry.visibility', 'entry', entry_id, {'before': before, 'after': payload.hidden, 'reason': payload.reason})
    db.commit()
    return {'status': 'updated'}


@router.get('/api/posts/{post_id}/media')
def review_media(post_id: int, request: Request, db: Session = Depends(get_db), actor: User = Depends(staff)):
    from config import UPLOAD_DIR
    record = db.get(Post, post_id)
    url = (record.video_url or record.image_url) if record else None
    if not url or not url.startswith('/uploads/') or '/' in url[len('/uploads/'):]:
        raise HTTPException(404, 'Media not found')
    audit(db, actor, 'post.media_review', 'post', post_id, {'purpose': 'moderation'})
    db.commit()
    from services.media_storage import serve_media
    return serve_media(db, url[len('/uploads/'):], 'video/mp4' if record.video_url else 'image/jpeg', request, UPLOAD_DIR)


class StudentReview(BaseModel):
    approve: bool


@router.get('/api/student-verifications')
def student_review_queue(db: Session = Depends(get_db), actor: User = Depends(administrator)):
    from models import CatalogItem, StudentVerification

    rows = db.query(StudentVerification, User.username, CatalogItem.name).join(
        User, User.id == StudentVerification.user_id).join(CatalogItem, CatalogItem.id == StudentVerification.campus_id
    ).filter(StudentVerification.status == 'pending_review').order_by(StudentVerification.user_id).limit(100)
    return [{'user_id': row.user_id, 'username': username, 'campus': campus} for row, username, campus in rows]


@router.get('/api/student-verifications/{user_id}/proof')
def student_id_proof(user_id: int, db: Session = Depends(get_db), actor: User = Depends(administrator)):
    from models import StudentVerification
    from services.student_verification import read_proof

    row = db.get(StudentVerification, user_id)
    if not row or row.status != 'pending_review' or not row.proof_key:
        raise HTTPException(404, 'ID unavailable')
    return read_proof(row.proof_key)


@router.post('/api/student-verifications/{user_id}/review')
def review_student(user_id: int, payload: StudentReview, db: Session = Depends(get_db), actor: User = Depends(administrator)):
    from datetime import datetime, timezone
    import logging

    from sqlalchemy import update

    from models import StudentVerification
    from services.student_verification import get_campus, remove_proof, verify_student

    user = db.query(User).filter(User.id == user_id).with_for_update().first()
    row = db.get(StudentVerification, user_id)
    if not row or row.status != 'pending_review' or not user:
        raise HTTPException(404, 'Review unavailable')
    if payload.approve and (not user.is_active or user.user_type != 'normal' or user.student_verified_at):
        raise HTTPException(409, 'Student account unavailable')
    status = 'verified' if payload.approve else 'rejected'
    key = row.proof_key
    result = db.execute(update(StudentVerification).where(
        StudentVerification.user_id == user_id, StudentVerification.status == 'pending_review',
        StudentVerification.proof_key == key,
    ).values(status=status, proof_key=None))
    if result.rowcount != 1:
        raise HTTPException(409, 'Review already completed')
    if payload.approve:
        verify_student(user, get_campus(db, row.campus_id), datetime.now(timezone.utc))
    audit(db, actor, f'student.{status}', 'user', user_id, {'campus_id': row.campus_id})
    db.commit()
    if key:
        try:
            remove_proof(key)
        except Exception:
            logging.getLogger(__name__).warning('Student proof cleanup failed')
    return {'status': status}


@router.get('/api/commerce')
def commerce(db: Session = Depends(get_db), actor: User = Depends(staff)):
    from datetime import datetime, timezone

    from sqlalchemy import func

    from models import Deal, DealClaim, Payment
    from routers.deals import open_deal

    revenue = db.query(func.coalesce(func.sum(Payment.amount_inr), 0)).filter(
        Payment.environment == 'live', Payment.status == 'succeeded').scalar()
    return {'payu_revenue_inr': str(revenue), 'active_flash_deals': db.query(Deal).filter(
        *open_deal(datetime.now(timezone.utc))).count(),
        'qr_redemptions': db.query(DealClaim).filter(DealClaim.redeemed_at.is_not(None)).count()}


@router.get('/api/business-reviews')
def business_reviews(db: Session = Depends(get_db), actor: User = Depends(administrator)):
    from sqlalchemy import or_

    pending = db.query(User).filter(User.user_type == 'partner', User.is_active == True, User.is_verified_partner == False,
        or_(User.business_review_status.is_(None), User.business_review_status == 'pending')).order_by(User.id).limit(100)
    return [{'id': user.id, 'username': user.username, 'name': user.full_name, 'details': user.partner_details,
             'contact': user.contact_details} for user in pending]


@router.post('/api/business-reviews/{user_id}')
def approve_business(user_id: int, decision: StudentReview, db: Session = Depends(get_db), actor: User = Depends(administrator)):
    from sqlalchemy import or_, update

    status = 'approved' if decision.approve else 'rejected'
    result = db.execute(update(User).where(User.id == user_id, User.user_type == 'partner', User.is_active == True,
        User.is_verified_partner == False,
        or_(User.business_review_status.is_(None), User.business_review_status == 'pending')
    ).values(is_verified_partner=decision.approve, business_review_status=status))
    if not result.rowcount:
        raise HTTPException(409, 'Business review unavailable')
    audit(db, actor, f'business.{status}', 'user', user_id, {})
    db.commit()
    return {'status': status}


class CityStatus(BaseModel):
    is_active: bool


@router.get('/api/cities')
def cities(db: Session = Depends(get_db), actor: User = Depends(administrator)):
    from models import City
    return [{'id': city.id, 'name': city.name, 'is_active': city.is_active} for city in db.query(City).order_by(City.name)]


@router.patch('/api/cities/{city_id}')
def change_city_status(city_id: str, payload: CityStatus, db: Session = Depends(get_db), actor: User = Depends(administrator)):
    from models import City

    city = db.query(City).filter(City.id == city_id).with_for_update().first()
    if not city:
        raise HTTPException(404, 'City not found')
    if city.is_active != payload.is_active:
        audit(db, actor, 'city.launch_status', 'city', 0,
              {'city_id': city.id, 'before': city.is_active, 'after': payload.is_active})
        city.is_active = payload.is_active
        db.commit()
    return {'id': city.id, 'is_active': city.is_active}
