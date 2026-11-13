"""Trusted operator recovery only; never log or echo the new password."""
from getpass import getpass
import json
from database import SessionLocal
from models import User, AuditLog
from routers.auth import get_password_hash


def main():
    username = input('Username: ').strip()
    reason = input('Audit reason: ').strip()
    if len(reason) < 3:
        raise SystemExit('An audit reason is required')
    password = getpass('New password (hidden): ')
    if password != getpass('Confirm password (hidden): '):
        raise SystemExit('Passwords do not match')
    hashed = get_password_hash(password)
    with SessionLocal() as db:
        user = db.query(User).filter(User.username == username).first()
        if not user:
            raise SystemExit('Account not found')
        user.password_hash = hashed
        user.session_version += 1
        db.add(AuditLog(actor_id=0, action='operator.password_reset', target_type='user', target_id=user.id,
            details=json.dumps({'reason': reason})))
        db.commit()
    print('Password changed and existing sessions revoked.')


if __name__ == '__main__':
    main()
