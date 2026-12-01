"""Staging startup with serialized migrations and one API worker."""
import os
import subprocess
import sys


def prepare():
    if os.getenv('APP_ENV') != 'staging':
        raise RuntimeError('This launcher only starts staging')
    import config
    media = config.UPLOAD_DIR
    media.mkdir(parents=True, exist_ok=True)
    probe = media / '.write-check'
    with probe.open('w') as file:
        file.write('ok')
    probe.unlink()
    # Alembic serializes staging migrations with the account workflow.
    subprocess.run([sys.executable, '-m', 'alembic', '-c', str(config.BASE_DIR / 'alembic.ini'), 'upgrade', 'head'], check=True)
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
