"""Trusted Render shell only. Idempotent staging personas; never runs on deployment."""
import argparse
import os
from datetime import date, datetime, timezone
from getpass import getpass
from sqlalchemy import text
import config
from database import SessionLocal
from models import User, AuditLog
from seed_test_accounts import PERSONAS
from routers.auth import get_password_hash


def create_accounts(db, password):
    # Existing records/passwords/posts/follows/messages/verification are never overwritten.
    for suffix, kind, category in PERSONAS:
        username = 'test_' + suffix
        if db.query(User.id).filter(User.username == username).first():
            print(username, 'already exists; preserved')
            continue
        row = User(username=username, email=username + '@example.invalid', password_hash=get_password_hash(password),
            full_name='STAGING TEST — ' + suffix.title(), dob=date(2000, 1, 1), gender='Other', user_type=kind,
            partner_details=category, selected_plan='free_tier' if kind == 'partner' else None,
            role='user', is_active=True, is_verified_partner=False, registered_on=datetime.now(timezone.utc).date())
        db.add(row)
        db.flush()
        db.add(AuditLog(actor_id=0, action='operator.staging_persona', target_type='user', target_id=row.id,
            details='{"reason":"Explicit staging test account initialization"}'))
        print('Created', username, '(unverified; no admin privileges)')
    db.commit()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--from-environment', action='store_true', help='Trusted GitHub Actions secret input; never print values')
    args = parser.parse_args()
    if config.APP_ENV != 'staging':
        raise SystemExit('Staging-only operator command')
    with SessionLocal() as db:
        if db.bind.dialect.name != 'postgresql' or db.execute(text('select current_database()')).scalar() != 'wson_staging':
            raise SystemExit('Refusing to seed a different database')
        password = os.getenv('WSON_STAGING_TEST_PASSWORD', '') if args.from_environment else getpass('Initial test password (hidden; at least 16 bytes): ')
        confirmation = password if args.from_environment else getpass('Confirm password (hidden): ')
        if len(password.encode()) < 16 or password != confirmation:
            raise SystemExit('Password must match and be at least 16 bytes')
        # Validate bcrypt upper limit before creating any rows.
        get_password_hash(password)
        create_accounts(db, password)


if __name__ == '__main__':
    main()
