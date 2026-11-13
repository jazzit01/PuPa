"""Private, separate PostgreSQL test runtime. Never selects a production database."""
import argparse
import json
import os
from pathlib import Path
import secrets
import subprocess
import sys
import time
from urllib.parse import quote

ROOT = Path(__file__).resolve().parents[1]
STATE = Path(os.environ.get('WSON_TEST_STATE_DIR', ROOT.parent / '.wson-test')).resolve()
NAME = 'wson-development-test-db'
DOCKER = ['docker', '--host=unix:///var/run/docker.sock']


def docker(*args, **kwargs):
    env = {k: v for k, v in os.environ.items() if k not in {'DOCKER_HOST', 'DOCKER_CONTEXT', 'DOCKER_TLS', 'DOCKER_TLS_VERIFY', 'DOCKER_CERT_PATH'}}
    return subprocess.run([*DOCKER, *args], check=True, env=env, **kwargs)


def private_json(path, value):
    with open(path, 'w', opener=lambda p, flags: os.open(p, flags, 0o600)) as file:
        json.dump(value, file)
    path.chmod(0o600)


def credentials():
    path = STATE / 'runtime-secrets.json'
    if not path.exists():
        raise SystemExit('Run setup first. No test credentials found.')
    if path.stat().st_mode & 0o077:
        raise SystemExit('Test secrets must have mode 0600.')
    return json.loads(path.read_text())


def environment():
    # Explicit test values override inherited production variables.
    values = credentials()
    return {**os.environ, **values, 'APP_ENV': 'test', 'UPLOAD_DIR': str(STATE / 'uploads')}


def setup():
    STATE.mkdir(mode=0o700, parents=True, exist_ok=True)
    STATE.chmod(0o700)
    path = STATE / 'runtime-secrets.json'
    if not path.exists():
        private_json(path, {'SECRET_KEY': os.environ.get('WSON_TEST_SECRET_KEY') or secrets.token_urlsafe(48),
            'WSON_TEST_DB_PASSWORD': os.environ.get('WSON_TEST_DB_PASSWORD') or secrets.token_urlsafe(32),
            'WSON_TEST_PASSWORD': os.environ.get('WSON_TEST_PASSWORD') or secrets.token_urlsafe(24)})
    values = credentials()
    if len(values['WSON_TEST_DB_PASSWORD']) < 16 or any(char in values['WSON_TEST_DB_PASSWORD'] for char in '\r\n'):
        raise SystemExit('Test database password must be at least 16 characters with no line breaks')
    containers = docker('ps', '-a', '--filter', f'name=^/{NAME}$', '--format', '{{.Names}}', capture_output=True, text=True).stdout.splitlines()
    if NAME not in containers:
        envfile = STATE / 'postgres.env'
        with open(envfile, 'w', opener=lambda p, flags: os.open(p, flags, 0o600)) as file:
            file.write('POSTGRES_USER=wson_test\nPOSTGRES_DB=wson_test\nPOSTGRES_PASSWORD=' + values['WSON_TEST_DB_PASSWORD'] + '\n')
        try:
            docker('run', '-d', '--name', NAME, '--label', 'wson.environment=test',
                '--env-file', str(envfile), '-p', '127.0.0.1::5432',
                '--mount', 'type=volume,source=wson-development-test-data,target=/var/lib/postgresql/data',
                '--memory', '512m', '--cpus', '1', 'postgres:16-alpine', stdout=subprocess.DEVNULL)
        finally:
            envfile.unlink(missing_ok=True)
    info = json.loads(docker('inspect', NAME, capture_output=True, text=True).stdout)[0]
    if info['Config']['Labels'].get('wson.environment') != 'test':
        raise SystemExit('Refusing to reuse an unmarked database container')
    docker('start', NAME, stdout=subprocess.DEVNULL)
    info = json.loads(docker('inspect', NAME, capture_output=True, text=True).stdout)[0]
    bindings = info['NetworkSettings']['Ports']['5432/tcp']
    if len(bindings) != 1 or bindings[0]['HostIp'] != '127.0.0.1':
        raise SystemExit('Test PostgreSQL must bind only to loopback')
    port = bindings[0]['HostPort']
    values['DATABASE_URL'] = f"postgresql://wson_test:{quote(values['WSON_TEST_DB_PASSWORD'], safe='')}@127.0.0.1:{port}/wson_test"
    values['WSON_TEST_DATABASE_URL'] = values['DATABASE_URL']
    private_json(path, values)
    for _ in range(30):
        ready = subprocess.run([*DOCKER, 'exec', NAME, 'pg_isready', '-U', 'wson_test', '-d', 'wson_test'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        if ready.returncode == 0:
            break
        time.sleep(1)
    else:
        raise SystemExit('Test database did not become ready')
    subprocess.run([sys.executable, '-m', 'alembic', '-c', 'backend/alembic.ini', 'upgrade', 'head'], cwd=ROOT, env=environment(), check=True)
    subprocess.run([sys.executable, 'backend/seed_test_accounts.py'], cwd=ROOT, env=environment(), check=True)
    print('Separate PostgreSQL test environment ready. No admin account created.')
    print('Private runtime secrets are stored outside Git in', path)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=['setup', 'api', 'exec'])
    parser.add_argument('command', nargs=argparse.REMAINDER)
    args = parser.parse_args()
    if args.action == 'setup':
        setup()
    elif args.action == 'api':
        subprocess.run([sys.executable, '-m', 'uvicorn', 'main:app', '--host', '127.0.0.1', '--port', '8000', '--no-access-log'], cwd=ROOT / 'backend', env=environment(), check=True)
    else:
        command = args.command[1:] if args.command[:1] == ['--'] else args.command
        if not command:
            parser.error('exec needs a command after --')
        subprocess.run(command, cwd=ROOT, env=environment(), check=True)


if __name__ == '__main__':
    main()
