"""Non-destructive, opt-in development sample. Never creates an administrator."""
from datetime import date
from getpass import getpass
import config
from database import SessionLocal
from models import User, Post
from routers.auth import get_password_hash


def main():
    if config.APP_ENV != 'development':
        raise SystemExit('Sample data is only available in development')
    password_hash = get_password_hash(getpass('Password for new demo_student (hidden): '))
    with SessionLocal() as db:
        if db.query(User).filter(User.username == 'demo_student').first():
            print('Demo account already exists; no changes made.')
            return
        user = User(username='demo_student', email='demo_student@example.com', password_hash=password_hash,
            full_name='Demo Student', dob=date(2000, 1, 1), gender='Other', user_type='normal', college_name='Demo College')
        db.add(user); db.flush()
        db.add(Post(user_id=user.id, content='Welcome to WSON. This is a development sample.'))
        db.commit()
        print('Created demo_student with one sample post; role remains user.')


if __name__ == '__main__':
    main()
