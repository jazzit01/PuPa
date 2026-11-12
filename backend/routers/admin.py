"""Administrative APIs. Role checks and audit writes are enforced on the server."""
import json
from pathlib import Path
from typing import Literal
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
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
    return {'users': db.query(User).count(), 'active_users': db.query(User).filter(User.is_active == True).count(),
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
    if not post:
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
