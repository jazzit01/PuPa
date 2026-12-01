"""CI seeding uses no server JWT secret and never issues authentication tokens."""
import os
import secrets

if os.getenv('APP_ENV') != 'staging':
    raise SystemExit('Staging-only bootstrap')
# Required only by shared config imports; not used for server tokens or persisted.
os.environ['SECRET_KEY'] = secrets.token_urlsafe(48)
from manage_staging_accounts import main

if __name__ == '__main__':
    main(rotate_environment_passwords=True)
