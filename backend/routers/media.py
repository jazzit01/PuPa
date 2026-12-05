from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import FileResponse
from sqlalchemy import and_, or_
from sqlalchemy.orm import Session
from database import get_db
from config import UPLOAD_DIR
from models import User, Post, PostPhoto, MediaAsset, PulseStory
from routers.pulse import visible_pulses
from routers.auth import get_current_user
from services.post_media import unregistered_media
from services.policy import profile_audience_clause, visible_posts, visible_user_clause

router = APIRouter(tags=['Media'])


@router.api_route('/uploads/{filename}', methods=['GET', 'HEAD'])
def media(filename: str, request: Request, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    if '/' in filename or '\\' in filename or filename.startswith(('.', 'ping-')):
        raise HTTPException(404, 'Media not found')
    asset = db.get(MediaAsset, filename)
    pending = unregistered_media(filename, UPLOAD_DIR) if not asset else None
    if pending and pending.owner_id == user.id:
        from services.media_storage import serve_media
        return serve_media(db, filename, pending.content_type, request, UPLOAD_DIR, asset=pending)
    url = f'/uploads/{filename}'
    allowed = filename == 'default.jpg' or (asset and asset.owner_id == user.id)
    if not allowed:
        allowed = visible_posts(db, user).filter(or_(Post.image_url == url, Post.video_url == url, Post.id.in_(db.query(PostPhoto.post_id).filter_by(url=url)))).first() is not None
    if not allowed:
        allowed = visible_pulses(db, user).filter(PulseStory.media_url == url).first() is not None
    if not allowed:
        # Avatars are part of the minimal profile, but never cross a block/suspension.
        allowed = db.query(User.id).filter(visible_user_clause(user.id), or_(User.profile_image_url == url, and_(User.cover_image_url == url, profile_audience_clause(User.id, user.id)))).first() is not None
    if not allowed:
        raise HTTPException(404, 'Media not found')
    from services.media_storage import serve_media
    return serve_media(db, filename, asset.content_type if asset else 'image/jpeg', request, UPLOAD_DIR)
