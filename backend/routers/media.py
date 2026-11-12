from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse
from sqlalchemy import or_
from sqlalchemy.orm import Session
from database import get_db
from config import UPLOAD_DIR
from models import User, Post, MediaAsset
from routers.auth import get_current_user
from services.policy import visible_posts, visible_user_clause

router = APIRouter(tags=['Media'])


@router.get('/uploads/{filename}')
def media(filename: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    if '/' in filename or '\\' in filename or filename.startswith('.'):
        raise HTTPException(404, 'Media not found')
    asset = db.get(MediaAsset, filename)
    url = f'/uploads/{filename}'
    allowed = filename == 'default.jpg' or (asset and asset.owner_id == user.id)
    if not allowed:
        allowed = visible_posts(db, user).filter(or_(Post.image_url == url, Post.video_url == url)).first() is not None
    if not allowed:
        # Avatars are part of the minimal profile, but never cross a block/suspension.
        allowed = db.query(User.id).filter(visible_user_clause(user.id), User.profile_image_url == url).first() is not None
    path = UPLOAD_DIR / filename
    if not allowed or not path.is_file():
        raise HTTPException(404, 'Media not found')
    return FileResponse(path, media_type=asset.content_type if asset else 'image/jpeg', headers={
        'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff'})
