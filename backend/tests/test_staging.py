import json
import os
from pathlib import Path
import subprocess
import sys
from zipfile import ZipFile
from datetime import date
from models import User, AuditLog
from routers.auth import get_password_hash, verify_password
from test_auth import login, signup
from manage_staging_accounts import create_accounts

ROOT = Path(__file__).resolve().parents[2]


def test_public_registration_in_staging_reserves_test_identities(api, monkeypatch):
    import config
    monkeypatch.setattr(config, 'APP_ENV', 'staging')
    client, _ = api
    payload = dict(username='newstudent', email='newstudent@example.com', password='StrongPass123',
                   full_name='New Student', dob='2000-01-01', gender='Other', user_type='normal')
    assert client.post('/auth/register', json={**payload, 'username': 'test_student'}).status_code == 403
    assert client.post('/auth/register', json={**payload, 'email': 'test_cafe@example.invalid'}).status_code == 422
    assert client.post('/auth/register', json=payload).status_code == 200
    assert signup(client).status_code == 200


def test_staging_personas_are_idempotent_and_preserve_existing_data(api):
    _, factory = api
    with factory() as db:
        db.add(User(username='test_student', email='existing@example.com', password_hash=get_password_hash('OriginalPassword123'),
            full_name='Preserved student', dob=date(2000, 1, 1), gender='Other', user_type='normal', is_active=True))
        db.commit()
        before = db.query(User).one().password_hash
        create_accounts(db, 'Synthetic-staging-password-123')
        create_accounts(db, 'Another-staging-password-456')
        assert db.query(User).count() == 6
        assert db.query(AuditLog).count() == 5
        assert db.query(User).filter(User.username == 'test_student').one().password_hash == before
        assert all(user.role == 'user' and not user.is_verified_partner for user in db.query(User))


def test_staging_password_rotation_invalidates_old_credentials_and_sessions(api):
    client, factory = api
    previous = 'Synthetic-staging-password-123'
    replacement = 'Another-staging-password-456'
    with factory() as db:
        create_accounts(db, previous)
    token = login(client, 'test_student', previous).json()['access_token']
    with factory() as db:
        create_accounts(db, replacement, rotate_passwords=True)
        assert all(verify_password(replacement, user.password_hash) and user.session_version == 1
                   for user in db.query(User))
        create_accounts(db, replacement, rotate_passwords=True)
        assert db.query(AuditLog).filter_by(action='operator.staging_persona_password').count() == 6
    assert login(client, 'test_student', previous).status_code == 401
    assert login(client, 'test_student', replacement).status_code == 200
    assert client.get('/users/me', headers={'Authorization': f'Bearer {token}'}).status_code == 401


def config_process(**changes):
    env = {**os.environ, 'APP_ENV': 'staging', 'DATABASE_URL': 'postgres://user:synthetic@db-internal/wson_staging',
        'SECRET_KEY': 'synthetic-staging-test-key-with-at-least-32-bytes',
        'CORS_ORIGINS': 'https://wson-staging-api.onrender.com', **changes}
    return subprocess.run([sys.executable, '-c', 'import config; from sqlalchemy.engine import make_url; u=make_url(config.DATABASE_URL); print(u.drivername, u.database, u.query.get("sslmode"))'],
        cwd=ROOT / 'backend', env=env, capture_output=True, text=True)


def test_hosted_config_enforces_separate_database_https_tls_and_secret():
    valid = config_process()
    assert valid.returncode == 0 and valid.stdout.strip() == 'postgresql wson_staging require'
    stronger = config_process(DATABASE_URL='postgresql://user:synthetic@db/wson_staging?sslmode=verify-full')
    assert stronger.returncode == 0 and 'verify-full' in stronger.stdout
    assert config_process(DATABASE_URL='postgresql://user:synthetic@db/wson_staging?sslmode=disable').returncode != 0
    neon = config_process(DATABASE_URL='postgresql://user:synthetic@ep-stage.us-east-2.aws.neon.tech/wson_staging?sslmode=require')
    assert neon.returncode == 0 and 'verify-full' in neon.stdout
    assert config_process(DATABASE_URL='postgresql://user:synthetic@ep-stage-pooler.us-east-2.aws.neon.tech/wson_staging').returncode != 0
    for changes in [{'SECRET_KEY': 'weak'}, {'CORS_ORIGINS': 'http://localhost:8000'}, {'CORS_ORIGINS': ''},
                    {'DATABASE_URL': 'postgresql://user:synthetic@db/production'}, {'DATABASE_URL': 'sqlite://'}]:
        assert config_process(**changes).returncode != 0


def test_apk_verifier_rejects_metro_only_or_missing_native_assets(tmp_path):
    import importlib.util
    spec = importlib.util.spec_from_file_location('apkverify', ROOT / 'frontend/tools/verify-staging-apk.py')
    module = importlib.util.module_from_spec(spec); spec.loader.exec_module(module)
    import pytest
    for bundle, native in [(False, True), (True, False), (True, True)]:
        path = tmp_path / f'{bundle}-{native}.apk'
        with ZipFile(path, 'w') as apk:
            if bundle: apk.writestr('assets/index.android.bundle', b'X' * 100001)
            if native: apk.writestr('lib/arm64-v8a/libtest.so', b'synthetic')
        if bundle and native:
            module.verify(path)
        else:
            with pytest.raises((ValueError, KeyError)): module.verify(path)
