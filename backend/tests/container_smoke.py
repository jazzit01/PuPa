"""Disposable PostgreSQL/API container smoke. No public ports, retained data or credentials."""
import argparse
from io import BytesIO
import json
import os
from pathlib import Path
import secrets
import subprocess
import tempfile
import time
from uuid import uuid4
import requests
from PIL import Image


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--image', required=True, help='Locally built WSON API image')
    args = parser.parse_args()
    suffix = uuid4().hex[:10]
    network, pg, api = (f'wson-smoke-{kind}-{suffix}' for kind in ('net', 'pg', 'api'))
    environment = dict(os.environ)
    for key in ('DOCKER_HOST', 'DOCKER_CONTEXT', 'DOCKER_TLS', 'DOCKER_TLS_VERIFY', 'DOCKER_CERT_PATH'): environment.pop(key, None)
    def docker(*arguments, check=True):
        result = subprocess.run(['docker', '--host=unix:///var/run/docker.sock', *arguments], env=environment, capture_output=True, text=True)
        if check and result.returncode: raise RuntimeError(f'Docker {arguments[0]} failed (sensitive command arguments omitted)')
        return result
    db_password, signing_key, password = (secrets.token_urlsafe(32) for _ in range(3))
    database_url = f'postgresql://postgres:{db_password}@{pg}:5432/wson_test'
    try:
        docker('network', 'create', network)
        docker('run', '--detach', '--rm', '--name', pg, '--network', network,
            '-e', f'POSTGRES_PASSWORD={db_password}', '-e', 'POSTGRES_DB=wson_test', 'postgres:16-alpine')
        for _ in range(100):
            if docker('exec', pg, 'pg_isready', '-U', 'postgres', '-d', 'wson_test', check=False).returncode == 0: break
            time.sleep(.1)
        else: raise RuntimeError('Disposable PostgreSQL did not become ready')
        docker('run', '--rm', '--network', network, '-e', f'DATABASE_URL={database_url}', '-e', f'SECRET_KEY={signing_key}',
            args.image, 'alembic', '-c', 'alembic.ini', 'upgrade', 'head')
        docker('run', '--detach', '--name', api, '--network', network, '-p', '127.0.0.1::8000',
            '--read-only', '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges:true', '--memory', '1g', '--cpus', '2', '--pids-limit', '128',
            '--tmpfs', '/tmp:rw,noexec,nosuid,size=256m,mode=1777',
            '--tmpfs', '/app/uploads:rw,noexec,nosuid,size=128m,uid=10001,gid=10001,mode=0755',
            '-e', 'APP_ENV=development', '-e', f'DATABASE_URL={database_url}', '-e', f'SECRET_KEY={signing_key}',
            # This test migrates wson_test separately and exercises local-media development mode.
            # The staging smoke exercises the image's default staging_start.py command.
            args.image, 'python', '-m', 'uvicorn', 'main:app', '--host', '0.0.0.0', '--port', '8000',
            '--workers', '1', '--no-access-log', '--no-proxy-headers')
        def api_failure(reason):
            state = docker('inspect', '--format', '{{json .State}}', api, check=False).stdout.strip()
            logs = docker('logs', '--tail', '80', api, check=False)
            detail = f'{reason}\nContainer state: {state}\nStartup logs:\n{logs.stdout}{logs.stderr}'
            for secret in (database_url, db_password, signing_key, password):
                detail = detail.replace(secret, '[REDACTED]')
            return RuntimeError(detail)
        port = docker('port', api, '8000/tcp').stdout.strip().split(':')[-1]
        base = f'http://127.0.0.1:{port}'
        for _ in range(100):
            try:
                if requests.get(base + '/health/ready', timeout=1).status_code == 200: break
            except requests.RequestException: pass
            if docker('inspect', '--format', '{{.State.Running}}', api, check=False).stdout.strip() != 'true':
                raise api_failure('Read-only API container exited before readiness')
            time.sleep(.1)
        else: raise api_failure('Read-only API container did not become ready')
        assert docker('exec', api, 'id', '-u').stdout.strip() == '10001'
        def signup(name, account):
            response = requests.post(base + '/auth/signup', json={'username': name, 'email': name + '@example.com', 'password': password,
                'full_name': 'Container test', 'dob': '2000-01-01', 'gender': 'Other', 'user_type': account, 'selected_plan': 'yearly'}, timeout=10)
            assert response.status_code == 200
        def auth(name):
            response = requests.post(base + '/auth/token', data={'username': name, 'password': password}, timeout=10)
            assert response.status_code == 200
            return {'Authorization': 'Bearer ' + response.json()['access_token']}
        signup('student_smoke', 'normal'); signup('partner_smoke', 'partner')
        student, partner = auth('student_smoke'), auth('partner_smoke')
        profile = requests.get(base + '/users/me', headers=partner, timeout=10).json()
        assert profile['selected_plan'] == 'free_tier' and profile['is_verified_partner'] is False
        image = BytesIO(); Image.new('RGB', (16, 16)).save(image, 'PNG')
        assert requests.post(base + '/posts/upload', files={'file': ('image.png', image.getvalue(), 'image/png')}, timeout=10).status_code == 401
        uploaded = requests.post(base + '/posts/upload', headers=student, files={'file': ('image.png', image.getvalue(), 'image/png')}, timeout=15)
        assert uploaded.status_code == 200
        media_url = uploaded.json()['url']
        post = requests.post(base + '/posts/', headers=student, json={'content': 'Container integration test', 'image_url': media_url}, timeout=10)
        assert post.status_code == 200
        pid = post.json()['id']
        requests.post(base + '/users/1/follow', headers=partner, timeout=10).raise_for_status()
        requests.put(base + '/users/me/settings', headers=student, json={'is_private': True}, timeout=10).raise_for_status()
        assert requests.get(base + f'/posts/{pid}', headers=partner, timeout=10).status_code == 404
        requests.put(base + '/safety/follow-requests/2', headers=student, timeout=10).raise_for_status()
        assert requests.get(base + media_url, headers=partner, timeout=10).status_code == 200
        with tempfile.TemporaryDirectory(prefix='wson-runtime-video-') as folder:
            clip = Path(folder) / 'clip.mp4'
            subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-f', 'lavfi', '-i', 'color=c=teal:s=64x64:d=1', '-c:v', 'libx264', '-threads', '2', str(clip)], check=True)
            response = requests.post(base + '/posts/upload-video', headers=student, files={'file': ('clip.mp4', clip.read_bytes(), 'video/mp4')}, timeout=45)
            assert response.status_code == 200 and 0 < response.json()['duration_seconds'] <= 8
        docker('exec', api, 'python', 'manage_admin.py', '--username', 'student_smoke', '--role', 'admin', '--reason', 'Disposable runtime validation')
        assert requests.get(base + '/admin/api/users', headers=student, timeout=10).status_code == 401
        student = auth('student_smoke')
        assert requests.get(base + '/admin/api/analytics', headers=student, timeout=10).status_code == 200
        assert requests.patch(base + '/admin/api/users/2/verification', headers=student, json={'verified': True, 'reason': 'Disposable verification check'}, timeout=10).status_code == 200
        logs = requests.get(base + '/admin/api/audit', headers=student, timeout=10).json()['items']
        assert {'operator.role', 'user.verification'}.issubset({row['action'] for row in logs})
        print('PASS: disposable PostgreSQL migrations, non-root/read-only API, free signup, consent, images/video, admin authorization and audit')
    finally:
        docker('rm', '-f', api, check=False); docker('stop', pg, check=False); docker('network', 'rm', network, check=False)


if __name__ == '__main__':
    main()
