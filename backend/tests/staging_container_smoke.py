"""Disposable TLS PostgreSQL + staging startup, durable accounts/media across redeploy."""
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
    parser = argparse.ArgumentParser(); parser.add_argument('--image', required=True); args = parser.parse_args()
    suffix = uuid4().hex[:10]
    network, pg, api, data, uploads = [f'wson-stage-smoke-{kind}-{suffix}' for kind in ('net', 'pg', 'api', 'data', 'uploads')]
    env = {key: value for key, value in os.environ.items() if key not in {'DOCKER_HOST', 'DOCKER_CONTEXT', 'DOCKER_TLS', 'DOCKER_TLS_VERIFY', 'DOCKER_CERT_PATH'}}
    def docker(*arguments, check=True):
        result = subprocess.run(['docker', '--host=unix:///var/run/docker.sock', *arguments], env=env, capture_output=True, text=True)
        if check and result.returncode:
            raise RuntimeError(f'Disposable Docker {arguments[0]} failed; secret-bearing arguments/output omitted')
        return result
    with tempfile.TemporaryDirectory(prefix='wson-staging-smoke-') as folder:
        root = Path(folder)
        password, jwt_key, account_password = [secrets.token_urlsafe(32) for _ in range(3)]
        subprocess.run(['openssl', 'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=staging-smoke',
            '-keyout', str(root / 'server.key'), '-out', str(root / 'server.crt')], check=True, capture_output=True)
        pg_env = root / 'pg.env'; pg_env.write_text(f'POSTGRES_DB=wson_staging\nPOSTGRES_PASSWORD={password}\n'); pg_env.chmod(0o600)
        api_env = root / 'api.env'; api_env.write_text(f'APP_ENV=staging\nPORT=10000\nDATABASE_URL=postgresql://postgres:{password}@{pg}:5432/wson_staging\nSECRET_KEY={jwt_key}\nCORS_ORIGINS=https://wson-smoke.onrender.com\nUPLOAD_DIR=/app/uploads\nSMOKE_ACCOUNT_PASSWORD={account_password}\nRENDER_GIT_COMMIT=' + 'c'*40 + '\n'); api_env.chmod(0o600)
        try:
            docker('network', 'create', network)
            docker('volume', 'create', data)
            docker('volume', 'create', uploads)
            docker('run', '-d', '--name', pg, '--network', network, '--env-file', str(pg_env),
                '--mount', f'type=bind,src={root},dst=/cert-source,readonly', '--mount', f'type=volume,src={data},dst=/var/lib/postgresql/data',
                'postgres:16-alpine', 'sh', '-ec', 'cp /cert-source/server.key /tmp/server.key; cp /cert-source/server.crt /tmp/server.crt; chown postgres:postgres /tmp/server.key /tmp/server.crt; chmod 600 /tmp/server.key; exec docker-entrypoint.sh postgres -c ssl=on -c ssl_cert_file=/tmp/server.crt -c ssl_key_file=/tmp/server.key')
            for _ in range(100):
                if docker('exec', pg, 'pg_isready', '-U', 'postgres', '-d', 'wson_staging', check=False).returncode == 0: break
                time.sleep(.2)
            else: raise RuntimeError('TLS test PostgreSQL unavailable')
            def launch_api():
                docker('run', '-d', '--name', api, '--network', network, '--env-file', str(api_env), '-p', '127.0.0.1::10000',
                    '--read-only', '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges:true', '--memory', '512m', '--cpus', '2',
                    '--tmpfs', '/tmp:rw,noexec,nosuid,size=256m,mode=1777',
                    '--mount', f'type=volume,src={uploads},dst=/app/uploads',
                    args.image)  # Exercise the Docker default used by Render Free.
                port = docker('port', api, '10000/tcp').stdout.strip().split(':')[-1]
                base = 'http://127.0.0.1:' + port
                for _ in range(150):
                    try:
                        response = requests.get(base + '/health/ready', timeout=1)
                        if response.status_code == 200:
                            assert response.json()['environment'] == 'staging'
                            assert response.json()['revision'] == 'c'*40
                            assert response.headers['Strict-Transport-Security'] == 'max-age=31536000'
                            return base
                    except requests.RequestException: pass
                    time.sleep(.2)
                raise RuntimeError('Staging startup/migrations/readiness failed')
            base = launch_api()
            assert docker('exec', api, 'id', '-u').stdout.strip() == '10001'
            assert requests.post(base + '/auth/signup', json={'username':'uninvited','email':'uninvited@example.com','password':account_password,'full_name':'Test','dob':'2000-01-01','gender':'Other','user_type':'normal'}, timeout=10).status_code == 403
            seed = "import os; from database import SessionLocal; from manage_staging_accounts import create_accounts; db=SessionLocal(); create_accounts(db,os.environ['SMOKE_ACCOUNT_PASSWORD']); db.close()"
            docker('exec', api, 'python', '-c', seed)
            def auth():
                result = requests.post(base + '/auth/token', data={'username':'test_student','password':account_password}, timeout=10)
                assert result.status_code == 200
                return {'Authorization': 'Bearer ' + result.json()['access_token']}
            headers = auth()
            image = BytesIO(); Image.new('RGB', (48,48), 'teal').save(image, 'PNG')
            uploaded = requests.post(base + '/posts/upload', headers=headers, files={'file':('test.png',image.getvalue(),'image/png')}, timeout=15)
            assert uploaded.status_code == 200
            media_url = uploaded.json()['url']
            post = requests.post(base + '/posts/', headers=headers, json={'content':'STAGING SMOKE ONLY','image_url':media_url}, timeout=10)
            assert post.status_code == 200
            pid = post.json()['id']
            clip = root / 'sample.mp4'
            subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-f', 'lavfi', '-i', 'color=c=teal:s=64x64:d=1', '-c:v', 'libx264', '-threads', '2', str(clip)], check=True)
            video = requests.post(base + '/posts/upload-video', headers=headers, files={'file':('clip.mp4',clip.read_bytes(),'video/mp4')}, timeout=45)
            assert video.status_code == 200
            video_url = video.json()['url']
            assert requests.post(base + '/posts/', headers=headers, json={'video_url':video_url}, timeout=10).status_code == 200
            flags = requests.get(base + '/community/config', timeout=10).json()
            assert flags['billing_enabled'] is False and flags['introductory_registration_free'] is True
            # Recreate the API container with the same database, signing identity, and local fallback volume.
            docker('rm', '-f', api)
            base = launch_api()
            assert requests.get(base + f'/posts/{pid}', headers=headers, timeout=10).status_code == 200
            assert requests.get(base + media_url, headers=headers, timeout=10).status_code == 200
            ranged = requests.get(base + video_url, headers={**headers, 'Range':'bytes=0-63'}, timeout=10)
            assert ranged.status_code == 206 and len(ranged.content) == 64
            assert requests.get(base + '/admin/api/me', headers=headers, timeout=10).status_code == 403
            docker('exec', api, 'python', '-c', seed)
            count = docker('exec', api, 'python', '-c', 'from database import SessionLocal; from models import User; db=SessionLocal(); print(db.query(User).count())').stdout.strip()
            assert count == '6'
            assert auth()
            sql = (Path(__file__).resolve().parents[2] / 'deployment/neon_grant_staging_admin.sql').read_text().replace('YOUR_REGISTERED_USERNAME', 'test_student')
            granted = subprocess.run(['docker', '--host=unix:///var/run/docker.sock', 'exec', '-i', pg, 'psql', '-U', 'postgres', '-d', 'wson_staging', '-v', 'ON_ERROR_STOP=1'], input=sql, env=env, capture_output=True, text=True)
            assert granted.returncode == 0
            assert requests.get(base + '/admin/api/me', headers=headers, timeout=10).status_code == 401
            assert requests.get(base + '/admin/api/me', headers=auth(), timeout=10).status_code == 200
            print('PASS: TLS PostgreSQL, staging-only startup/migrations, non-root API, invite-only accounts, free registration, stable login/token/posts/media across API recreation, idempotent six personas and an explicit audited SQL Editor admin grant/session revocation.')
        finally:
            docker('rm', '-f', api, check=False); docker('rm', '-f', pg, check=False)
            docker('volume', 'rm', data, uploads, check=False); docker('network', 'rm', network, check=False)


if __name__ == '__main__':
    main()
