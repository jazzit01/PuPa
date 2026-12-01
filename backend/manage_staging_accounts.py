"""Explicit staging account initialization through a trusted shell or CI."""
import argparse
import os
from datetime import date, datetime, timezone
from getpass import getpass
from sqlalchemy import func, text
import config
from database import SessionLocal
from models import User, AuditLog
from staging_personas import PERSONAS
from routers.auth import get_password_hash, verify_password


def create_accounts(db, password, *, rotate_passwords=False):
    for suffix, kind, category in PERSONAS:
        username = 'test_' + suffix
        email = username + '@example.invalid'
        existing = db.query(User).filter(func.lower(User.username) == username).with_for_update().one_or_none()
        if existing:
            if not rotate_passwords:
                print(username, 'already exists; preserved')
                continue
            if existing.username != username or existing.email != email or existing.role != 'user' or existing.user_type != kind:
                raise SystemExit(f'Refusing to reset {username}: its identity or role differs from the staging persona')
            if not verify_password(password, existing.password_hash):
                existing.password_hash = get_password_hash(password)
                existing.session_version += 1
                db.add(AuditLog(actor_id=0, action='operator.staging_persona_password', target_type='user', target_id=existing.id,
                    details='{"reason":"Staging test password rotation"}'))
                print('Updated password for', username)
            continue
        row = User(username=username, email=email, password_hash=get_password_hash(password),
            full_name='STAGING TEST — ' + suffix.title(), dob=date(2000, 1, 1), gender='Other', user_type=kind,
            partner_details=category, selected_plan='free_tier' if kind == 'partner' else None,
            role='user', is_active=True, is_verified_partner=False, registered_on=datetime.now(timezone.utc).date())
        db.add(row)
        db.flush()
        db.add(AuditLog(actor_id=0, action='operator.staging_persona', target_type='user', target_id=row.id,
            details='{"reason":"Explicit staging test account initialization"}'))
        print('Created', username, '(unverified; no admin privileges)')
    db.commit()


def main(*, rotate_environment_passwords=False):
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
        create_accounts(db, password, rotate_passwords=rotate_environment_passwords and args.from_environment)


if __name__ == '__main__':
    main()
