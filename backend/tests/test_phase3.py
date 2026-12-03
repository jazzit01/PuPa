from datetime import datetime, timedelta, timezone
from io import BytesIO

from PIL import Image

import config
from models import CatalogItem, City, CommunityEntry, SquadMember, SquadMessage, StudentVerification, User
from test_auth import signup
from test_security_foundation import headers, pair


def test_squad_membership_is_idempotent_and_chat_is_private(api):
    client, factory, alice, bob = pair(api)
    signup(client, username='outsider', email='outsider@example.com')
    outsider = headers(client, 'outsider')
    made = client.post('/posts', headers=alice, json={'content': 'Build a map', 'category': 'collab', 'roles_needed': [' Design ', 'DEV', 'design']})
    assert made.status_code == 200, made.text
    assert made.json()['roles_needed'] == ['design', 'dev']
    post_id = made.json()['id']
    join = f'/posts/{post_id}/join-squad'
    chat = f'/chat/squads/{post_id}/messages'
    assert client.get(chat, headers=bob).status_code == 404
    assert client.post(join, headers=bob).json() == client.post(join, headers=bob).json() == {'squad_id': post_id}
    assert client.get('/chat/squads', headers=alice).json()[0]['id'] == post_id
    message = {'content': 'hi squad', 'client_id': 'first'}
    first = client.post(chat, headers=bob, json=message)
    assert first.status_code == 200, first.text
    assert client.post(chat, headers=bob, json=message).json() == first.json()
    assert client.get(chat, headers=alice).json()['messages'][0]['content'] == 'hi squad'
    assert client.get(chat, headers=outsider).status_code == 404
    client.put('/safety/blocks/2', headers=alice)
    assert client.get(chat, headers=bob).status_code == 404
    with factory() as db:
        assert db.query(SquadMember).count() == 2
        assert db.query(SquadMessage).count() == 1


def test_otp_and_campus_lock_across_reads(api, monkeypatch, tmp_path):
    client, factory, alice, bob = pair(api)
    signup(client, username='peer', email='peer@example.com')
    peer = headers(client, 'peer')
    monkeypatch.setattr(config, 'SMTP_HOST', 'smtp.invalid')
    monkeypatch.setattr(config, 'MAIL_FROM', 'sender@example.com')
    delivered = []
    monkeypatch.setattr('routers.users.send_student_code', lambda *args: delivered.append(args))
    with factory.begin() as db:
        db.add(CatalogItem(id=10, kind='college', name='Example campus', student_email_domain='example.edu'))
        student = db.query(User).filter_by(username='peer').one()
        student.student_verified_at = datetime.now(timezone.utc)
        student.student_campus_id = student.campus_id = 10
        db.get(User, 2).campus_id = 10

    monkeypatch.setattr('routers.posts.UPLOAD_DIR', tmp_path)
    monkeypatch.setattr('routers.media.UPLOAD_DIR', tmp_path)
    image = BytesIO()
    Image.new('RGB', (32, 32)).save(image, 'PNG')
    uploaded = client.post('/posts/upload', headers=alice, files={'file': ('secret.png', image.getvalue(), 'image/png')})
    assert uploaded.status_code == 200
    media = uploaded.json()['url']
    create = {'image_url': media, 'content': 'campus secret', 'campus_only': True, 'category': 'collab'}
    assert client.post('/posts', headers=alice, json=create).status_code == 403
    path = '/users/me/student-verification'
    assert client.post(path + '/email', headers=alice, json={'campus_id': 10, 'email': 'student@other.edu'}).status_code == 422
    assert client.post(path + '/email', headers=alice, json={'campus_id': 10, 'email': 'student@example.edu'}).status_code == 200
    assert len(delivered) == 1
    code = delivered[0][1]
    with factory() as db:
        assert db.get(StudentVerification, 1).otp_digest != code
    assert client.post(path + '/confirm', headers=alice, json={'code': code}).json()['status'] == 'verified'
    assert client.post(path + '/confirm', headers=alice, json={'code': code}).status_code == 422
    with factory() as db:
        assert db.get(User, 1).student_email == 'student@example.edu'
        row = db.get(StudentVerification, 1)
        assert row.otp_digest is None and row.email is None
    assert client.put('/users/me', headers=alice, json={'campus_id': 11}).status_code == 403
    post_id = client.post('/posts', headers=alice, json=create).json()['id']
    assert client.get(f'/posts/{post_id}', headers=bob).status_code == 404
    assert client.post(f'/posts/{post_id}/join-squad', headers=bob).status_code == 404
    assert client.get('/posts/feed', headers=bob).json() == []
    assert client.get(f'/posts/{post_id}', headers=peer).status_code == 200
    assert client.get(media, headers=bob).status_code == 404
    assert client.get(media, headers=peer).status_code == 200
    wrapper = client.post('/posts', headers=peer, json={'repost_of_id': post_id}).json()['id']
    assert client.get(f'/posts/{wrapper}', headers=bob).status_code == 404
    assert all(row['id'] != post_id for row in client.get('/hotspots/radar', headers=peer).json()['posts'])


def test_student_id_is_admin_only_and_removed_after_review(api, monkeypatch, tmp_path):
    client, factory, alice, bob = pair(api)
    monkeypatch.setattr(config, 'UPLOAD_DIR', tmp_path)
    monkeypatch.setattr(config, 'R2_BUCKET_NAME', '')
    with factory.begin() as db:
        db.add(CatalogItem(id=10, kind='college', name='Manual campus'))
        db.get(User, 2).role = 'admin'
    image = BytesIO()
    Image.new('RGB', (48, 32)).save(image, 'PNG')
    response = client.post('/users/me/student-verification/id?campus_id=10', headers=alice,
                           files={'file': ('card.png', image.getvalue(), 'image/png')})
    assert response.status_code == 201, response.text
    assert client.get('/users/me/student-verification', headers=alice).json()['status'] == 'pending_review'
    proof = '/admin/api/student-verifications/1/proof'
    assert client.get(proof, headers=alice).status_code == 403
    assert client.get(proof, headers=bob).headers['content-type'] == 'image/jpeg'
    filename = next((tmp_path / '.student-verification').iterdir())
    assert client.get(f'/uploads/{filename.name}', headers=bob).status_code == 404
    assert client.post('/admin/api/student-verifications/1/review', headers=bob, json={'approve': True}).json()['status'] == 'verified'
    assert not filename.exists()
    assert client.get(proof, headers=bob).status_code == 404
    assert client.get('/users/me/student-verification', headers=alice).json() == {'status': 'verified', 'campus_id': 10}


def test_radar_distance_density_and_inactive_city_fallback(api):
    client, factory, alice, bob = pair(api)
    with factory.begin() as db:
        db.add(City(id='inactive', name='Inactive city', is_active=False, center_lat=20, center_lng=78))
        now = datetime.now(timezone.utc)
        db.add_all(CommunityEntry(user_id=1, kind='offer', title=title, body='offer',
                                  latitude=lat, longitude=73.855, expires_at=now + timedelta(hours=valid))
                   for title, lat, valid in [('far offer', 18.55, 1), ('near offer', 18.522, 1), ('expired offer', 18.52, -1)])
    for auth, text, lat in [(alice, 'far', 18.55), (alice, 'closest', 18.521), (bob, 'neighbor', 18.522)]:
        assert client.post('/posts', headers=auth, json={'content': text, 'latitude': lat, 'longitude': 73.855}).status_code == 200
    assert client.post('/posts', headers=bob, json={'content': 'Unpinned vibe'}).status_code == 200
    assert client.get('/hotspots/radar?lat=18.52', headers=alice).status_code == 422
    data = client.get('/hotspots/radar?lat=18.52&lng=73.855&radius_km=5', headers=alice).json()
    assert [post['content'] for post in data['posts']] == ['closest', 'neighbor', 'far', 'Unpinned vibe']
    assert data['posts'][-1]['distance_km'] is None
    assert [item['title'] for item in data['deals']] == ['near offer', 'far offer']
    assert data['active_count'] == 2
    assert [item['active_count'] for item in data['clusters']] == [2]
    fallback = client.get('/hotspots/radar?lat=20&lng=78&radius_km=5', headers=alice).json()
    assert fallback['expanding'] and fallback['city']['is_active'] is False
    assert not fallback['clusters'] and all(post['distance_km'] is None for post in fallback['posts'])
