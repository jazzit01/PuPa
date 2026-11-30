from fastapi import HTTPException
from models import MediaAsset, Post
from services.post_media import unregistered_media


def validate_media_reference(db, user, url, expected_type='image', directory=None):
    if not url:
        return
    if not url.startswith('/uploads/') or '/' in url[len('/uploads/'):]:
        raise HTTPException(422, 'Use an image uploaded by this account')
    filename = url[len('/uploads/'):]
    asset = db.get(MediaAsset, filename)
    new_asset = asset is None
    if new_asset:
        asset = unregistered_media(filename, directory)
    if asset and not asset.content_type.startswith(expected_type + '/'):
        raise HTTPException(422, 'Media type does not match this field')
    if not asset and expected_type == 'image' and (user.profile_image_url == url or db.query(Post).filter(Post.user_id == user.id, Post.image_url == url).first()):
        return
    if not asset or asset.owner_id != user.id:
        raise HTTPException(403, 'Media is not owned by this account')
    if new_asset:
        if db.bind.dialect.name == 'postgresql':
            from sqlalchemy.dialects.postgresql import insert
        else:
            from sqlalchemy.dialects.sqlite import insert
        db.execute(insert(MediaAsset).values(
            filename=asset.filename, owner_id=asset.owner_id, content_type=asset.content_type,
            byte_size=asset.byte_size, duration_seconds=asset.duration_seconds,
            storage_backend=asset.storage_backend,
        ).on_conflict_do_nothing(index_elements=['filename']))
    return asset
