from datetime import datetime, timedelta
from io import BytesIO
import hashlib
import pytest
from PIL import Image
import config
from models import User, Post, UserSettings, PasswordReset, AuditLog, Report
from test_auth import signup, login


def headers(client, username='alice'):
    result = login(client, username)
    assert result.status_code == 200, result.text
    return {'Authorization': 'Bearer ' + result.json()['access_token']}


def pair(api):
    client, factory = api
    assert signup(client).status_code == 200
    assert signup(client, username='bob', email='bob@example.com').status_code == 200
    return client, factory, headers(client), headers(client, 'bob')


def test_recovery_is_delivered_once_and_revokes_sessions(api, monkeypatch):
    client, factory = api
    signup(client)
    old_headers = headers(client)
    monkeypatch.setattr(config, 'SMTP_HOST', 'test.invalid')
    monkeypatch.setattr(config, 'MAIL_FROM', 'noreply@example.com')
    delivered = []
    monkeypatch.setattr('routers.auth.send_recovery_email', lambda address, token: delivered.append((address, token)))
    known = client.post('/auth/forgot-password', json={'email': 'alice@example.com'})
    missing = client.post('/auth/forgot-password', json={'email': 'missing@example.com'})
    assert known.status_code == missing.status_code == 202
    assert known.json() == missing.json()
    assert len(delivered) == 1
    token = delivered[0][1]
    with factory() as db:
        saved = db.query(PasswordReset).one()
        assert saved.digest == hashlib.sha256(token.encode()).hexdigest()
        assert token not in saved.digest
    payload = {'token': token, 'new_password': 'Changed123'}
    assert client.post('/auth/reset-password', json=payload).status_code == 200
    assert client.post('/auth/reset-password', json=payload).status_code == 400
    assert client.get('/users/me', headers=old_headers).status_code == 401
    assert login(client).status_code == 401
    assert login(client, password='Changed123').status_code == 200


def test_expired_reset_and_other_outstanding_codes_cannot_be_used(api, monkeypatch):
    client, factory = api
    signup(client)
    monkeypatch.setattr(config, 'SMTP_HOST', 'test.invalid')
    monkeypatch.setattr(config, 'MAIL_FROM', 'noreply@example.com')
    codes = []
    monkeypatch.setattr('routers.auth.send_recovery_email', lambda address, token: codes.append(token))
    for _ in range(3):
        assert client.post('/auth/forgot-password', json={'email': 'alice@example.com'}).status_code == 202
    with factory() as db:
        expired = db.get(PasswordReset, hashlib.sha256(codes[0].encode()).hexdigest())
        expired.expires_at = datetime.utcnow() - timedelta(seconds=1)
        db.commit()
    assert client.post('/auth/reset-password', json={'token': codes[0], 'new_password': 'Changed123'}).status_code == 400
    assert client.post('/auth/reset-password', json={'token': codes[1], 'new_password': 'Changed123'}).status_code == 200
    assert client.post('/auth/reset-password', json={'token': codes[2], 'new_password': 'Other12345'}).status_code == 400


def test_identity_is_immutable_after_username_change(api):
    client, factory, alice, bob = pair(api)
    assert client.put('/users/me', headers=alice, json={'username': 'renamed'}).status_code == 200
    assert client.put('/users/me', headers=bob, json={'username': 'alice'}).status_code == 200
    assert client.get('/users/me', headers=alice).json()['username'] == 'renamed'


def test_password_change_revokes_current_session(api):
    client, _ = api
    signup(client)
    auth = headers(client)
    assert client.put('/users/password', headers=auth, json={'old_password': 'StrongPass123', 'new_password': 'Changed123'}).status_code == 200
    assert client.get('/users/me', headers=auth).status_code == 401


def test_login_rate_limit_ignores_spoofed_forwarded_headers(api):
    client, _ = api
    # Rotate usernames so the per-account failure limit stays out of the way: this checks the per-IP limit.
    for i in range(30):
        assert client.post('/auth/token', data={'username': f'missing{i}', 'password': 'wrong'}, headers={'X-Forwarded-For': str(i)}).status_code == 401
    result = client.post('/auth/token', data={'username': 'missing-final', 'password': 'wrong'})
    assert result.status_code == 429
    assert 'Retry-After' in result.headers


def test_private_posts_are_hidden_everywhere_until_approval(api):
    client, factory, alice, bob = pair(api)
    assert client.put('/users/me/settings', headers=alice, json={'is_private': True, 'show_college_public': False}).status_code == 200
    post = client.post('/posts/', headers=alice, json={'content': '#secret private', 'location_name': 'Secret Cafe', 'latitude': 18.52, 'longitude': 73.85})
    assert post.status_code == 200, post.text
    pid = post.json()['id']
    for path in (f'/posts/{pid}', f'/posts/{pid}/comments'):
        assert client.get(path, headers=bob).status_code == 404
    for path in ('/posts/feed', '/posts/popular', '/posts/saved'):
        assert client.get(path, headers=bob).json() == []
    assert client.get('/posts/topics/secret', headers=bob).json()['posts'] == []
    assert client.get('/posts/hotspots', headers=bob).json() == []
    assert client.get('/posts/trending', headers=bob).json()['topics'] == []
    for path in (f'/posts/{pid}/save', f'/posts/{pid}/praise', f'/posts/{pid}/shoutout'):
        assert client.post(path, headers=bob).status_code == 404
    assert client.post(f'/posts/{pid}/comment', headers=bob, json={'content': 'bypass'}).status_code == 404
    assert client.post('/users/1/follow', headers=bob).json()['status'] == 'requested'
    assert client.get(f'/posts/{pid}', headers=bob).status_code == 404
    assert client.put('/safety/follow-requests/2', headers=alice).status_code == 200
    assert client.get(f'/posts/{pid}', headers=bob).status_code == 200


def test_private_original_cannot_leak_through_public_shoutout(api):
    client, factory, alice, bob = pair(api)
    pid = client.post('/posts/', headers=alice, json={'content': 'public then private'}).json()['id']
    assert client.post(f'/posts/{pid}/shoutout', headers=bob).status_code == 200
    client.put('/users/me/settings', headers=alice, json={'is_private': True})
    assert client.get('/posts/feed', headers=bob).json() == []
    assert client.get('/users/2', headers=bob).json()['posts'] == []


def test_hidden_college_and_credentials_do_not_leak_in_untyped_feeds(api):
    client, factory, alice, bob = pair(api)
    client.put('/users/me', headers=alice, json={'college_name': 'Secret College'})
    client.put('/users/me/settings', headers=alice, json={'show_college_public': False})
    client.post('/posts/', headers=alice, json={'content': '#topic'})
    result = client.get('/posts/topics/topic', headers=bob)
    assert result.status_code == 200, result.text
    text = result.text
    for secret in ('Secret College', 'password_hash', 'alice@example.com', 'session_version'):
        assert secret not in text


def test_authenticated_upload_validates_content_ownership_and_privacy(api, monkeypatch, tmp_path):
    import routers.posts
    import routers.media
    monkeypatch.setattr(routers.posts, 'UPLOAD_DIR', tmp_path)
    monkeypatch.setattr(routers.media, 'UPLOAD_DIR', tmp_path)
    client, factory, alice, bob = pair(api)
    assert client.post('/posts/upload', files={'file': ('x.jpg', b'invalid', 'image/jpeg')}).status_code == 401
    assert client.post('/posts/upload', headers=alice, files={'file': ('x.jpg', b'invalid', 'image/jpeg')}).status_code == 415
    image = BytesIO(); Image.new('RGB', (8, 8)).save(image, 'PNG')
    uploaded = client.post('/posts/upload', headers=alice, files={'file': ('../../test.html', image.getvalue(), 'text/html')})
    assert uploaded.status_code == 200
    url = uploaded.json()['url']
    assert url.endswith('.jpg')
    assert client.get(url).status_code == 401
    assert client.get(url, headers=alice).status_code == 200
    assert client.get(url, headers=bob).status_code == 404
    assert client.post('/posts/', headers=bob, json={'content': 'stolen', 'image_url': url}).status_code == 403
    client.put('/users/me/settings', headers=alice, json={'is_private': True})
    assert client.post('/posts/', headers=alice, json={'image_url': url}).status_code == 200
    assert client.get(url, headers=bob).status_code == 404


def test_admin_enforces_roles_and_writes_audits(api):
    client, factory, alice, bob = pair(api)
    assert client.get('/admin/api/users').status_code == 401
    assert client.get('/admin/api/users', headers=alice).status_code == 403
    with factory() as db:
        db.get(User, 1).role = 'admin'
        db.get(User, 2).user_type = 'partner'
        db.commit()
    assert client.patch('/admin/api/users/2/verification', headers=alice, json={'verified': True, 'reason': 'Documents checked'}).status_code == 200
    assert client.patch('/admin/api/users/2/status', headers=alice, json={'is_active': False, 'reason': 'Abuse confirmed'}).status_code == 200
    assert client.get('/users/me', headers=bob).status_code == 401
    assert client.patch('/admin/api/users/1/status', headers=alice, json={'is_active': False, 'reason': 'No self lockout'}).status_code == 409
    with factory() as db:
        logs = db.query(AuditLog).all()
        assert [r.action for r in logs] == ['user.verification', 'user.status']
        assert all(r.actor_id == 1 for r in logs)


def test_moderator_can_hide_posts_but_not_grant_verification(api):
    client, factory, alice, bob = pair(api)
    pid = client.post('/posts/', headers=bob, json={'content': 'Reported post'}).json()['id']
    report = client.post('/safety/reports', headers=alice, json={'target_type': 'post', 'target_id': pid, 'reason': 'Spam content'})
    assert report.status_code == 201
    with factory() as db:
        db.get(User, 1).role = 'moderator'; db.commit()
    assert client.patch('/admin/api/users/2/verification', headers=alice, json={'verified': True, 'reason': 'Not allowed'}).status_code == 403
    assert client.get('/admin/api/audit', headers=alice).status_code == 403
    assert client.patch(f'/admin/api/posts/{pid}/visibility', headers=alice, json={'hidden': True, 'reason': 'Spam confirmed'}).status_code == 200
    assert client.get(f'/posts/{pid}', headers=bob).status_code == 404
    assert client.patch(f"/admin/api/reports/{report.json()['id']}", headers=alice, json={'status': 'resolved', 'reason': 'Post hidden'}).status_code == 200
    assert client.get('/admin/api/reports', headers=alice).json()['total'] == 0


def test_admin_shell_has_restrictive_headers(api):
    client, _ = api
    response = client.get('/admin')
    assert response.status_code == 200
    assert "frame-ancestors 'none'" in response.headers['Content-Security-Policy']
    assert response.headers['X-Content-Type-Options'] == 'nosniff'


def test_signup_normalizes_identity_and_rejects_invalid_data(api):
    client, _ = api
    assert signup(client, username='Alice', email='Alice@Example.com').status_code == 200
    assert signup(client, username='ALICE', email='other@example.com').status_code == 400
    assert signup(client, username='other', email='ALICE@example.com').status_code == 400
    assert signup(client, username='valid', email='not-an-email').status_code == 422
    assert signup(client, username='x', email='other@example.com').status_code == 422
    assert signup(client, username='another', email='other@example.com', dob='2999-01-01').status_code == 422
