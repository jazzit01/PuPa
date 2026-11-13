"""Trusted operator CLI. No public role-grant endpoint or default admin credentials."""
import argparse
import json
from sqlalchemy import func
from database import SessionLocal
from models import User, AuditLog


def main():
    parser = argparse.ArgumentParser(description='Grant/revoke WSON staff roles through trusted database access')
    identity = parser.add_mutually_exclusive_group(required=True)
    identity.add_argument('--username')
    identity.add_argument('--email', help='Existing registered email; never creates an account')
    parser.add_argument('--role', choices=['user', 'moderator', 'admin'], required=True)
    parser.add_argument('--reason', required=True)
    args = parser.parse_args()
    if len(args.reason.strip()) < 3:
        parser.error('Provide an audit reason')
    with SessionLocal() as db:
        if args.email:
            from pydantic import TypeAdapter, EmailStr, ValidationError
            try:
                email = str(TypeAdapter(EmailStr).validate_python(args.email)).lower()
            except ValidationError:
                parser.error('Provide a valid registered email')
            target = db.query(User).filter(func.lower(User.email) == email).first()
        else:
            target = db.query(User).filter(func.lower(User.username) == args.username.lower()).first()
        if not target or not target.is_active:
            parser.error('Active account not found; register through normal signup first')
        previous = target.role
        target.role = args.role
        target.session_version += 1
        db.add(AuditLog(actor_id=0, action='operator.role', target_type='user', target_id=target.id,
            details=json.dumps({'before': previous, 'after': args.role, 'reason': args.reason})))
        db.commit()
        print('Role updated and existing sessions revoked. Sign in again.')


if __name__ == '__main__':
    main()
