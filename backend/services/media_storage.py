"""Serve protected objects, local files and historical database blobs."""
from fastapi import HTTPException
from fastapi.responses import FileResponse, Response
from sqlalchemy import func
import config
from models import MediaAsset, MediaBlob


def used_bytes(db):
    return db.query(func.coalesce(func.sum(MediaAsset.byte_size), 0)).join(MediaBlob, MediaBlob.filename == MediaAsset.filename).scalar()


def serve_media(db, filename, content_type, request, directory=None, asset=None):
    if '/' in filename or '\\' in filename or filename.startswith('.'):
        raise HTTPException(404, 'Media not found')
    asset = asset if asset is not None else db.get(MediaAsset, filename)
    if asset and asset.storage_backend == 'r2':
        from services.post_media import stream_r2_media
        return stream_r2_media(asset, request)
    if asset and asset.storage_backend == 'local':
        path = (directory or config.UPLOAD_DIR) / filename
        if not path.is_file():
            raise HTTPException(404, 'Media not found')
        return FileResponse(path, media_type=content_type, headers={'Cache-Control': 'private, no-store'})
    metadata = db.query(MediaAsset.byte_size).join(MediaBlob, MediaBlob.filename == MediaAsset.filename).filter(MediaAsset.filename == filename).first()
    if metadata is None:
        path = (directory or config.UPLOAD_DIR) / filename
        if not path.is_file():
            raise HTTPException(404, 'Media not found')
        return FileResponse(path, media_type=content_type, headers={'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff'})
    size = metadata[0]
    headers = {'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Accept-Ranges': 'bytes'}
    status, start, end = 200, 0, size - 1
    value = request.headers.get('range')
    if value:
        try:
            if not value.startswith('bytes=') or ',' in value:
                raise ValueError()
            first, last = value[6:].split('-', 1)
            if not first:
                suffix = int(last)
                if suffix <= 0: raise ValueError()
                start = max(0, size - suffix)
            else:
                start = int(first)
                end = min(int(last), size - 1) if last else size - 1
            if start < 0 or start > end or start >= size: raise ValueError()
        except (ValueError, TypeError):
            return Response(status_code=416, headers={**headers, 'Content-Range': f'bytes */{size}'})
        status = 206
        headers['Content-Range'] = f'bytes {start}-{end}/{size}'
    headers['Content-Length'] = str(end - start + 1)
    # Read only the requested slice from Neon; HEAD never transfers the blob.
    data = b'' if request.method == 'HEAD' else bytes(db.query(func.substr(MediaBlob.content, start + 1, end - start + 1)).filter(MediaBlob.filename == filename).scalar())
    return Response(data, status_code=status, media_type=content_type, headers=headers)
