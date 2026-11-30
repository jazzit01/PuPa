"""Short-lived upload grants and validated, private post media."""
from datetime import datetime, timedelta, timezone
from functools import lru_cache
from io import BytesIO
import json
import re
from tempfile import TemporaryDirectory
from pathlib import Path
from typing import Literal
from uuid import uuid4

import boto3
from botocore.config import Config
from botocore.exceptions import BotoCoreError, ClientError
from botocore.session import Session
from fastapi import HTTPException
from fastapi.responses import Response, StreamingResponse
import jwt
from PIL import Image, UnidentifiedImageError
from pydantic import BaseModel, Field, model_validator

import config
from models import MediaAsset
from services.video import encode_video

MAX_VIDEO_SECONDS = 15
UPLOAD_TTL = 900
IMAGE_TYPES = {'image/jpeg', 'image/png', 'image/webp'}
VIDEO_TYPES = {'video/mp4', 'video/quicktime'}


def byte_limit(content_type):
    return (8 if content_type in IMAGE_TYPES else 20) * 1024 * 1024


class PresignInput(BaseModel):
    content_type: Literal['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime']
    byte_size: int = Field(gt=0)
    duration_seconds: float | None = Field(default=None, gt=0, le=MAX_VIDEO_SECONDS)

    @model_validator(mode='after')
    def validate_media(self):
        if self.byte_size > byte_limit(self.content_type):
            raise ValueError('Media exceeds the upload size limit')
        if self.content_type in IMAGE_TYPES and self.duration_seconds is not None:
            raise ValueError('Images have no video duration')
        return self


@lru_cache
def r2_client():
    # R2 has explicit credentials and does not depend on the host's AWS profile.
    session = boto3.Session(botocore_session=Session(session_vars={'profile': (None, None, None, None)}))
    return session.client(
        's3', endpoint_url=f'https://{config.R2_ACCOUNT_ID}.r2.cloudflarestorage.com',
        region_name='auto', aws_access_key_id=config.R2_ACCESS_KEY_ID,
        aws_secret_access_key=config.R2_SECRET_ACCESS_KEY,
        config=Config(signature_version='s3v4', connect_timeout=5, read_timeout=15,
                      request_checksum_calculation='when_required', response_checksum_validation='when_required'),
    )


def presign(user, payload):
    key = uuid4().hex
    remote = bool(config.R2_BUCKET_NAME)
    media_key = jwt.encode({
        'sub': str(user.id), 'ver': user.session_version, 'type': 'post_media', 'key': key,
        'remote': remote, 'mime': payload.content_type, 'size': payload.byte_size,
        'exp': datetime.now(timezone.utc) + timedelta(seconds=UPLOAD_TTL),
    }, config.SECRET_KEY, algorithm=config.ALGORITHM)
    headers = {'Content-Type': payload.content_type}
    url = '/posts/media/upload'
    if remote:
        url = r2_client().generate_presigned_url('put_object', Params={
            'Bucket': config.R2_BUCKET_NAME, 'Key': f'pending/{key}', 'ContentType': payload.content_type,
            'ContentLength': payload.byte_size,
        }, ExpiresIn=UPLOAD_TTL)
    else:
        headers['X-Media-Key'] = media_key
    return {'upload_url': url, 'media_key': media_key, 'method': 'PUT', 'headers': headers}


def validate_grant(user, media_key):
    try:
        grant = jwt.decode(media_key, config.SECRET_KEY, algorithms=[config.ALGORITHM],
                           options={'require': ['exp', 'sub']})
        if (grant.get('type') != 'post_media' or grant['sub'] != str(user.id) or
                grant.get('ver') != user.session_version or grant.get('remote') != bool(config.R2_BUCKET_NAME)):
            raise ValueError
        return grant
    except (jwt.InvalidTokenError, ValueError):
        raise HTTPException(403, 'Upload grant is invalid or expired') from None


def pending_file(key):
    folder = config.UPLOAD_DIR / '.pending'
    folder.mkdir(parents=True, exist_ok=True)
    return folder / key


def save_pending(grant, raw):
    if len(raw) != grant['size']:
        raise HTTPException(422, 'Upload size differs from the grant')
    path = pending_file(grant['key'])
    temporary = path.with_name(uuid4().hex)
    try:
        temporary.write_bytes(raw)
        temporary.replace(path)
    finally:
        temporary.unlink(missing_ok=True)


def get_pending(grant):
    key, size = grant['key'], grant['size']
    if not grant['remote']:
        try:
            with pending_file(key).open('rb') as source:
                return source.read(size + 1)
        except FileNotFoundError:
            raise HTTPException(422, 'Upload the media first') from None
    try:
        result = r2_client().get_object(Bucket=config.R2_BUCKET_NAME, Key=f'pending/{key}')
        with result['Body'] as source:
            if result['ContentLength'] != size:
                raise HTTPException(422, 'Upload size differs from the grant')
            return source.read(size + 1)
    except ClientError as error:
        if error.response['Error']['Code'] in {'NoSuchKey', '404'}:
            raise HTTPException(422, 'Upload the media first') from None
        raise HTTPException(503, 'Media storage unavailable') from error
    except BotoCoreError as error:
        raise HTTPException(503, 'Media storage unavailable') from error


def encode_image(raw):
    try:
        with Image.open(BytesIO(raw)) as image:
            if image.format not in {'JPEG', 'PNG', 'WEBP'} or image.width * image.height > 16_000_000:
                raise ValueError('Unsupported image')
            output = BytesIO()
            image.convert('RGB').save(output, format='JPEG', quality=85)
            return output.getvalue()
    except (UnidentifiedImageError, ValueError, OSError, Image.DecompressionBombError):
        raise HTTPException(415, 'Upload a valid JPEG, PNG, or WebP up to 16 megapixels') from None


def prepare_post_media(grant, owner_id):
    raw = get_pending(grant)
    if len(raw) != grant['size']:
        raise HTTPException(422, 'Upload size differs from the grant')
    cid = uuid4().hex
    duration = None
    if grant['mime'] in VIDEO_TYPES:
        filename, mime = f'{cid}.mp4', 'video/mp4'
        with TemporaryDirectory(prefix='wson-clip-') as temp:
            path = Path(temp) / filename
            duration = encode_video(raw, path, MAX_VIDEO_SECONDS)
            data = path.read_bytes()
    else:
        filename, mime = f'{cid}.jpg', 'image/jpeg'
        data = encode_image(raw)
    asset = store_media(filename, mime, data, owner_id, duration)
    asset.upload_id = grant['key']
    return asset


def store_media(filename, mime, data, owner_id, duration=None, directory=None, legacy=False):
    storage_backend = 'r2' if config.R2_BUCKET_NAME else 'local'
    metadata = {}
    if legacy:
        metadata = {'owner': str(owner_id), 'expires': str(int(datetime.now(timezone.utc).timestamp()) + UPLOAD_TTL),
                    'duration': str(duration) if duration is not None else ''}
    if storage_backend == 'r2':
        try:
            r2_client().put_object(Bucket=config.R2_BUCKET_NAME, Key=f'media/{filename}', Body=data,
                                   ContentType=mime, Metadata=metadata)
        except (ClientError, BotoCoreError) as error:
            raise HTTPException(503, 'Media storage unavailable') from error
    else:
        root = directory or config.UPLOAD_DIR
        (root / filename).write_bytes(data)
        if legacy:
            receipt = legacy_receipt(root, filename)
            try:
                receipt.parent.mkdir(parents=True, exist_ok=True)
                receipt.write_text(json.dumps(metadata), encoding='utf-8')
            except OSError:
                (root / filename).unlink(missing_ok=True)
                raise
    return MediaAsset(filename=filename, owner_id=owner_id, content_type=mime, byte_size=len(data),
                      duration_seconds=duration, storage_backend=storage_backend)


def legacy_receipt(directory, filename):
    receipts = directory / '.receipts'
    return receipts / f'{filename}.json'


def unregistered_media(filename, directory=None):
    """Load an expiring receipt written by the compatibility upload endpoints."""
    if not re.fullmatch(r'[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(?:jpg|mp4)', filename):
        return None
    remote = bool(config.R2_BUCKET_NAME)
    mime = 'video/mp4' if filename.endswith('.mp4') else 'image/jpeg'
    try:
        if remote:
            result = r2_client().head_object(Bucket=config.R2_BUCKET_NAME, Key=f'media/{filename}')
            metadata, size = result['Metadata'], result['ContentLength']
        else:
            root = directory or config.UPLOAD_DIR
            metadata = json.loads(legacy_receipt(root, filename).read_text(encoding='utf-8'))
            size = (root / filename).stat().st_size
        if int(metadata['expires']) <= datetime.now(timezone.utc).timestamp():
            return None
        return MediaAsset(filename=filename, owner_id=int(metadata['owner']), content_type=mime,
                          byte_size=size, duration_seconds=float(metadata['duration']) if metadata['duration'] else None,
                          storage_backend='r2' if remote else 'local')
    except (FileNotFoundError, KeyError, ValueError):
        return None
    except ClientError as error:
        if error.response['Error']['Code'] in {'NoSuchKey', '404', 'NotFound'}:
            return None
        raise HTTPException(503, 'Media storage unavailable') from error
    except BotoCoreError as error:
        raise HTTPException(503, 'Media storage unavailable') from error


def discard_pending(grant):
    if grant['remote']:
        r2_client().delete_object(Bucket=config.R2_BUCKET_NAME, Key=f"pending/{grant['key']}")
    else:
        pending_file(grant['key']).unlink(missing_ok=True)


def discard_media(asset, directory=None):
    if asset.storage_backend == 'r2':
        r2_client().delete_object(Bucket=config.R2_BUCKET_NAME, Key=f'media/{asset.filename}')
    else:
        ((directory or config.UPLOAD_DIR) / asset.filename).unlink(missing_ok=True)


def stream_r2_media(asset, request):
    if not config.R2_BUCKET_NAME:
        raise HTTPException(503, 'Media storage unavailable')
    options = {'Bucket': config.R2_BUCKET_NAME, 'Key': f'media/{asset.filename}'}
    headers = {'Cache-Control': 'private, no-store', 'Accept-Ranges': 'bytes'}
    try:
        if request.method == 'HEAD':
            result = r2_client().head_object(**options)
            headers['Content-Length'] = str(result['ContentLength'])
            return Response(headers=headers, media_type=asset.content_type)
        requested_range = request.headers.get('Range')
        if requested_range:
            if ',' in requested_range:
                return Response(status_code=416, headers={**headers, 'Content-Range': f'bytes */{asset.byte_size}'})
            options['Range'] = requested_range
        result = r2_client().get_object(**options)
    except ClientError as error:
        code = error.response['Error']['Code']
        if code in {'NoSuchKey', '404'}:
            raise HTTPException(404, 'Media not found') from None
        if code == 'InvalidRange':
            return Response(status_code=416, headers={**headers, 'Content-Range': f'bytes */{asset.byte_size}'})
        raise HTTPException(503, 'Media storage unavailable') from error
    except BotoCoreError as error:
        raise HTTPException(503, 'Media storage unavailable') from error
    headers['Content-Length'] = str(result['ContentLength'])
    if 'ContentRange' in result:
        headers['Content-Range'] = result['ContentRange']

    def chunks():
        with result['Body'] as source:
            yield from source.iter_chunks()

    return StreamingResponse(chunks(), status_code=206 if 'ContentRange' in result else 200,
                             headers=headers, media_type=asset.content_type)
