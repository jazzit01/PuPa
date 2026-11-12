from fastapi import HTTPException
from models import MediaAsset, Post


def validate_media_reference(db, user, url):
    if not url:
        return
    if not url.startswith('/uploads/') or '/' in url[len('/uploads/'):]:
        raise HTTPException(422, 'Use an image uploaded by this account')
    asset = db.get(MediaAsset, url[len('/uploads/'):])
    if not asset and (user.profile_image_url == url or db.query(Post).filter(Post.user_id == user.id, Post.image_url == url).first()):
        return
    if not asset or asset.owner_id != user.id:
        raise HTTPException(403, 'Media is not owned by this account')
