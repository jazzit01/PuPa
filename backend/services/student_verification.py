"""Private student evidence and campus-scoped verification helpers."""
import hashlib
import hmac
import os
import re
from uuid import uuid4

from botocore.exceptions import BotoCoreError, ClientError
from fastapi import HTTPException
from fastapi.responses import FileResponse, Response

import config
from models import CatalogItem
from services.post_media import encode_image, r2_client


def academic_domain(domain):
    return bool(re.fullmatch(r'(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:edu|ac\.in)', domain))


def get_campus(db, campus_id):
    campus = db.get(CatalogItem, campus_id)
    if not campus or campus.kind != 'college' or not campus.is_active:
        raise HTTPException(422, 'Choose an active campus')
    return campus


def otp_digest(user_id, email, code):
    return hmac.new(config.SECRET_KEY.encode(), f'student:{user_id}:{email}:{code}'.encode(), hashlib.sha256).hexdigest()


def proof_path(key):
    return config.UPLOAD_DIR / '.student-verification' / key


def save_proof(raw):
    encoded = encode_image(raw)
    name = f'{uuid4().hex}.jpg'
    if config.R2_BUCKET_NAME:
        try:
            r2_client().put_object(Bucket=config.R2_BUCKET_NAME, Key=f'student-verification/{name}',
                                   Body=encoded, ContentType='image/jpeg', CacheControl='private, no-store')
        except (BotoCoreError, ClientError) as error:
            raise HTTPException(503, 'Proof storage unavailable') from error
        return f'r2:{name}'
    path = proof_path(name)
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    with open(path, 'xb', opener=lambda path, flags: os.open(path, flags, 0o600)) as output:
        output.write(encoded)
    return f'local:{name}'


def read_proof(proof_key):
    backend, name = proof_key.split(':', 1)
    headers = {'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff'}
    if backend == 'local':
        path = proof_path(name)
        if not path.is_file():
            raise HTTPException(404, 'Proof unavailable')
        return FileResponse(path, media_type='image/jpeg', headers=headers)
    if not config.R2_BUCKET_NAME:
        raise HTTPException(503, 'Proof storage unavailable')
    try:
        data = r2_client().get_object(Bucket=config.R2_BUCKET_NAME, Key=f'student-verification/{name}')
        with data['Body'] as body:
            return Response(body.read(), media_type='image/jpeg', headers=headers)
    except (BotoCoreError, ClientError) as error:
        raise HTTPException(503, 'Proof storage unavailable') from error


def remove_proof(proof_key):
    backend, name = proof_key.split(':', 1)
    if backend == 'local':
        proof_path(name).unlink(missing_ok=True)
    else:
        r2_client().delete_object(Bucket=config.R2_BUCKET_NAME, Key=f'student-verification/{name}')


def verify_student(user, campus, verified_at, email=None):
    user.student_verified_at = verified_at
    user.student_campus_id = campus.id
    user.campus_id = campus.id
    user.college_name = campus.name
    user.student_email = email
