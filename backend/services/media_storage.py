"""Keep staging files private and durable in a bounded PostgreSQL test budget."""
from fastapi import HTTPException
from fastapi.responses import FileResponse, Response
from sqlalchemy import func, text
import config
from models import MediaAsset, MediaBlob


def used_bytes(db):
    return db.query(func.coalesce(func.sum(MediaAsset.byte_size), 0)).join(MediaBlob, MediaBlob.filename == MediaAsset.filename).scalar()


def persist_asset(db, asset, path):
    if config.MEDIA_STORAGE == 'database':
        if asset.byte_size > 20 * 1024 * 1024:
            raise HTTPException(413, 'Encoded media exceeds the 20 MiB test limit')
        if db.bind.dialect.name == 'postgresql':
            # Session-direct Neon endpoint; serialize the quota check with the write.
            db.execute(text('SELECT pg_advisory_xact_lock(87301945)'))
        if used_bytes(db) + asset.byte_size > config.MEDIA_DATABASE_LIMIT_BYTES:
            raise HTTPException(507, 'Shared test media storage is full. Text features still work; ask the operator to review test media usage.')
        content = path.read_bytes()
        if len(content) != asset.byte_size:
            raise HTTPException(500, 'Media could not be persisted')
        db.add(asset)
        db.flush()
        db.add(MediaBlob(filename=asset.filename, content=content))
    else:
        db.add(asset)
    db.commit()
    if config.MEDIA_STORAGE == 'database':
        path.unlink(missing_ok=True)  # Only a temporary validated/transcoded file.


def serve_media(db, filename, content_type, request, directory=None):
    if '/' in filename or '\\' in filename or filename.startswith('.'):
        raise HTTPException(404, 'Media not found')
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
