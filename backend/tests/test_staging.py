import json
import os
from pathlib import Path
import subprocess
import sys
from zipfile import ZipFile
from datetime import date
from models import User, AuditLog
from routers.auth import get_password_hash
from test_auth import signup
from manage_staging_accounts import create_accounts

ROOT = Path(__file__).resolve().parents[2]


def test_staging_signup_requires_explicit_operator_enable(api, monkeypatch):
    import config
    monkeypatch.setattr(config, 'APP_ENV', 'staging')
    monkeypatch.setattr(config, 'STAGING_SIGNUP_ENABLED', False)
    assert signup(api[0]).status_code == 403
    monkeypatch.setattr(config, 'STAGING_SIGNUP_ENABLED', True)
    assert signup(api[0]).status_code == 200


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


def test_postgres_sessions_are_pinned_to_utc_even_when_server_default_differs():
    import os
    import pytest
    from sqlalchemy import create_engine, text
    from database import use_utc_sessions
    url = os.getenv('WSON_TEST_DATABASE_URL')
    if not url:
        pytest.skip('PostgreSQL-only check')
    # Simulate a database whose default timezone is not UTC.
    engine = use_utc_sessions(create_engine(url, connect_args={'options': '-c timezone=Asia/Kolkata'}))
    try:
        with engine.connect() as connection:
            assert connection.execute(text('SHOW timezone')).scalar() == 'UTC'
            assert connection.execute(text('SELECT now()')).scalar().utcoffset().total_seconds() == 0
    finally:
        engine.dispose()
