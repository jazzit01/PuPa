"""Free staging startup: serialized migrations, bounded database media, one API worker."""
import os
import subprocess
import sys
import time
from sqlalchemy.exc import OperationalError
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url


def prepare():
    if os.getenv('APP_ENV') != 'staging':
        raise RuntimeError('This launcher only starts staging')
    import config
    url = make_url(config.DATABASE_URL)
    if url.database != 'wson_staging':
        raise RuntimeError('Staging requires its separate wson_staging database')
    # External staging database uses configured verified TLS (Neon: verify-full).
    from database import use_utc_sessions
    engine = use_utc_sessions(create_engine(url, pool_pre_ping=True, connect_args={'connect_timeout': 15}))
    media = config.UPLOAD_DIR
    if config.MEDIA_STORAGE != 'database':
        raise RuntimeError('Staging media must persist in PostgreSQL, not ephemeral disk')
    media.mkdir(parents=True, exist_ok=True)
    probe = media / '.write-check'
    with probe.open('w') as file:
        file.write('ok')
    probe.unlink()
    try:
        for attempt in range(3):
            try:
                connection = engine.connect()
                break
            except OperationalError:
                if attempt == 2: raise
                time.sleep(2 * (attempt + 1))
        with connection:
            connection.execute(text('SELECT pg_advisory_lock(87301944)'))
            try:
                subprocess.run([sys.executable, '-m', 'alembic', '-c', str(config.BASE_DIR / 'alembic.ini'), 'upgrade', 'head'], check=True)
            finally:
                connection.execute(text('SELECT pg_advisory_unlock(87301944)'))
    finally:
        engine.dispose()
    # Never seed, reset, delete, downgrade or stamp data during startup/deploy.


def main():
    prepare()
    port = int(os.getenv('PORT', '8000'))
    if not 1 <= port <= 65535:
        raise RuntimeError('Invalid API port')
    os.execv(sys.executable, [sys.executable, '-m', 'uvicorn', 'main:app', '--host', '0.0.0.0',
        '--port', str(port), '--workers', '1', '--no-access-log', '--no-proxy-headers'])


if __name__ == '__main__':
    main()
