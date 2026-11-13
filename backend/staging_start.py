"""Staging-only startup: serialized additive migrations, durable media, one API worker."""
import os
from pathlib import Path
import subprocess
import sys
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url


def prepare():
    if os.getenv('APP_ENV') != 'staging':
        raise RuntimeError('This launcher only starts staging')
    import config
    url = make_url(config.DATABASE_URL)
    if url.database != 'wson_staging':
        raise RuntimeError('Staging requires its separate wson_staging database')
    # Private Render Postgres uses self-signed TLS; require encryption without plaintext fallback.
    engine = create_engine(url, pool_pre_ping=True)
    media = config.UPLOAD_DIR
    if not media.is_absolute() or not str(media).startswith('/var/data/wson/'):
        raise RuntimeError('Staging media must use the persistent /var/data/wson disk')
    media.mkdir(parents=True, exist_ok=True)
    probe = media / '.write-check'
    with probe.open('w') as file:
        file.write('ok')
    probe.unlink()
    try:
        with engine.connect() as connection:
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
