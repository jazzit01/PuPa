"""Explicit synthetic personas in a separate PostgreSQL *_test database only."""
import os
from datetime import date, datetime, timezone
from sqlalchemy import text
from config import APP_ENV
from database import SessionLocal
from models import User
from routers.auth import get_password_hash

PERSONAS = [('student', 'normal', None), ('cafe', 'partner', 'Cafe / Restaurant'),
    ('shop', 'partner', 'Shop / Store'), ('college', 'partner', 'College'),
    ('coaching', 'partner', 'Coaching Center'), ('business', 'partner', 'Other Business')]


def main():
    if APP_ENV != 'test':
        raise SystemExit('Test personas require APP_ENV=test')
    password = os.environ.get('WSON_TEST_PASSWORD')
    if not password or len(password.encode()) < 16:
        raise SystemExit('Supply a random WSON_TEST_PASSWORD of at least 16 bytes through the environment')
    with SessionLocal() as db:
        if db.bind.dialect.name != 'postgresql' or not db.execute(text('select current_database()')).scalar().endswith('_test'):
            raise SystemExit('Refusing to seed anything except a separate PostgreSQL *_test database')
        for suffix, kind, category in PERSONAS:
            username = 'test_' + suffix
            if db.query(User.id).filter(User.username == username).first():
                print(username, 'already exists; left unchanged')
                continue
            db.add(User(username=username, email=username + '@example.invalid', password_hash=get_password_hash(password),
                full_name='TEST ONLY — ' + suffix.title(), dob=date(2000, 1, 1), gender='Other', user_type=kind,
                partner_details=category, college_name='TEST ONLY — College' if kind == 'normal' or suffix == 'college' else None,
                selected_plan='free_tier' if kind == 'partner' else None, role='user', is_active=True,
                is_verified_partner=False, registered_on=datetime.now(timezone.utc).date()))
            print('Created', username, username + '@example.invalid', kind, category or 'Student')
        db.commit()
    print('No fabricated posts, activity, verification or administrator credentials created.')


if __name__ == '__main__':
    main()
