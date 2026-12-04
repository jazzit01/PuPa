from datetime import datetime, timedelta, timezone
import logging
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session, joinedload
from starlette.concurrency import run_in_threadpool

from database import get_db
from models import MediaAsset, PulseStory, PulseView, User
from routers.auth import get_current_user
from schemas.post_schema import UserOut
from services import post_media
from services.policy import profile_audience_clause, visible_user_clause
from services.security import throttle
from services.squads import insert_once

router = APIRouter(prefix='/pulse', tags=['Pulse'])


def visible_pulses(db, user):
    return db.query(PulseStory).join(User, User.id == PulseStory.user_id).filter(
        visible_user_clause(user.id), profile_audience_clause(PulseStory.user_id, user.id), PulseStory.expires_at > datetime.now(timezone.utc),
    )


class PulseInput(BaseModel):
    text_content: str | None = Field(default=None, max_length=280)
    media_key: str | None = Field(default=None, max_length=512)
    bg_style: Literal['teal', 'plain', 'night'] = 'teal'


def pack(row, viewed=False):
    return dict(id=row.id, user_id=row.user_id, text_content=row.text_content, media_url=row.media_url,
                bg_style=row.bg_style, created_at=row.created_at, expires_at=row.expires_at,
                viewed=viewed, owner=UserOut.model_validate(row.owner).model_dump())


@router.get('/active')
def active(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    rows = visible_pulses(db, user).options(joinedload(PulseStory.owner)).order_by(PulseStory.id.desc()).limit(100).all()
    viewed = {row[0] for row in db.query(PulseView.story_id).filter(
        PulseView.user_id == user.id, PulseView.story_id.in_([story.id for story in rows])).all()}
    return [pack(row, row.id in viewed) for row in rows]


@router.post('', status_code=201)
async def create(payload: PulseInput, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    content = (payload.text_content or '').strip()
    if not content and not payload.media_key:
        raise HTTPException(422, 'Add text or a photo')
    throttle(db, 'pulse-create', str(user.id), 20, 3600)
    asset = None
    if payload.media_key:
        grant = post_media.validate_grant(user, payload.media_key)
        if grant['mime'] in post_media.VIDEO_TYPES:
            raise HTTPException(422, 'Use a photo for Pulse')
        if db.query(MediaAsset.filename).filter_by(upload_id=grant['key']).first():
            raise HTTPException(409, 'Upload already used')
        asset = await run_in_threadpool(post_media.prepare_post_media, grant, user.id)
    row = PulseStory(user_id=user.id, text_content=content or None,
                     media_url=f'/uploads/{asset.filename}' if asset else None, bg_style=payload.bg_style,
                     expires_at=datetime.now(timezone.utc) + timedelta(hours=24))
    try:
        if asset:
            db.add(asset)
        db.add(row)
        db.commit()
    except Exception:
        db.rollback()
        if asset:
            await run_in_threadpool(post_media.discard_media, asset)
        raise
    if asset:
        try:
            await run_in_threadpool(post_media.discard_pending, grant)
        except Exception:
            logging.getLogger(__name__).warning('Could not remove pending Pulse media')
    return pack(row)


@router.post('/{story_id}/view')
def view(story_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    if not visible_pulses(db, user).filter(PulseStory.id == story_id).first():
        raise HTTPException(404, 'Pulse not found')
    insert_once(db, PulseView, {'story_id': story_id, 'user_id': user.id}, ['story_id', 'user_id'])
    db.commit()
    return {'viewed': True}


@router.delete('/{story_id}', status_code=204)
def remove(story_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    row = db.query(PulseStory).filter_by(id=story_id, user_id=user.id).first()
    if not row:
        raise HTTPException(404, 'Pulse not found')
    db.query(PulseView).filter_by(story_id=story_id).delete()
    db.delete(row)
    db.commit()
