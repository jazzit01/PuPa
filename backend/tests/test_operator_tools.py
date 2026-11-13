"""Trusted tooling tests use only a disposable file DB, never a real operator account."""
import os
from pathlib import Path
import subprocess
import sys
from datetime import date
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from models import Base, User, AuditLog

ROOT = Path(__file__).resolve().parents[2]


def test_admin_email_bootstrap_requires_existing_account_and_audits(tmp_path):
    url = f'sqlite:///{tmp_path / "operator.db"}'
    engine = create_engine(url)
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        db.add(User(username='chosen_owner', email='chosen@example.com', password_hash='not-a-login-fixture',
            full_name='Disposable test owner', dob=date(2000, 1, 1), gender='Other', user_type='normal', is_active=True))
        db.commit()
    env = {**os.environ, 'DATABASE_URL': url, 'SECRET_KEY': 'operator-test-only-key', 'APP_ENV': 'test'}
    command = [sys.executable, 'backend/manage_admin.py', '--role', 'admin', '--reason', 'Disposable CLI validation']
    missing = subprocess.run(command + ['--email', 'missing@example.com'], cwd=ROOT, env=env, capture_output=True, text=True)
    assert missing.returncode != 0
    result = subprocess.run(command + ['--email', 'CHOSEN@example.com'], cwd=ROOT, env=env, capture_output=True, text=True)
    assert result.returncode == 0, result.stderr
    with Session(engine) as db:
        owner = db.query(User).one()
        assert owner.role == 'admin' and owner.session_version == 1
        log = db.query(AuditLog).one()
        assert log.action == 'operator.role' and log.target_id == owner.id
    engine.dispose()


def test_seed_refuses_non_test_environment_and_non_postgresql():
    for app_env, message in [('development', 'APP_ENV=test'), ('test', 'separate PostgreSQL')]:
        result = subprocess.run([sys.executable, 'backend/seed_test_accounts.py'], cwd=ROOT,
            env={**os.environ, 'APP_ENV': app_env, 'DATABASE_URL': 'sqlite://', 'SECRET_KEY': 'seed-test-only-key',
                 'WSON_TEST_PASSWORD': 'Synthetic-test-password-only'}, capture_output=True, text=True)
        assert result.returncode != 0
        assert message in result.stderr
        assert 'Synthetic-test-password-only' not in result.stdout + result.stderr
