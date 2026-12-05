from datetime import timedelta

from models import CatalogItem, Message, User
from services.ping import now, purge_expired
from test_auth import signup
from test_phase1_infra import png, upload, uploads
from test_security_foundation import headers, pair


def send(client, actor, receiver, **body):
    return client.post('/chats/ping', headers=actor, json={'receiver_id': receiver, **body})


def test_request_privacy_accept_delete_and_block(api):
    client, factory, alice, bob = pair(api)
    assert client.put('/users/me/settings', headers=bob, json={'ping_privacy': 'synced'}).json()['ping_privacy'] == 'synced'
    assert send(client, alice, 2, content='denied').status_code == 403
    assert client.put('/users/me/settings', headers=bob, json={'ping_privacy': 'campus_only'}).status_code == 200
    assert send(client, alice, 2, content='unverified').status_code == 403
    with factory.begin() as db:
        db.add(CatalogItem(id=77, kind='college', name='Test Ping Campus'))
        db.flush()
        for user_id in (1, 2):
            row = db.get(User, user_id)
            row.student_verified_at = now()
            row.student_campus_id = 77
    first = send(client, alice, 2, content='hello campus')
    assert first.status_code == 200, first.text
    assert client.get('/chat/inbox', headers=bob).json()[0]['is_request'] is True
    assert client.get('/chat/inbox', headers=alice).json()[0]['is_request'] is False
    assert client.post('/chat/requests/2/accept', headers=alice).status_code == 404
    assert client.post('/chat/requests/1/accept', headers=bob).status_code == 200
    assert client.get('/chat/inbox', headers=bob).json()[0]['is_request'] is False

    signup(client, username='third', email='third@example.com')
    third = headers(client, 'third')
    assert send(client, third, 1, content='discard').status_code == 200
    assert client.post('/chat/requests/3/delete', headers=alice).status_code == 200
    assert all(row['other_user_id'] != 3 for row in client.get('/chat/inbox', headers=alice).json())
    assert send(client, third, 1, content='try again').status_code == 403
    assert client.put('/safety/blocks/3', headers=alice).status_code == 200
    assert send(client, third, 1, content='blocked').status_code == 404


def test_vanish_reactions_and_participant_boundaries(api):
    client, factory, alice, bob = pair(api)
    signup(client, username='third', email='third@example.com')
    third = headers(client, 'third')
    first = send(client, alice, 2, content='stays').json()
    assert client.post('/chat/requests/1/accept', headers=bob).status_code == 200
    assert client.put('/chat/conversations/2/vanish', headers=alice, json={'vanish_mode': True}).status_code == 200
    assert client.put('/chat/conversations/2/vanish', headers=third, json={'vanish_mode': False}).status_code == 404
    second = send(client, bob, 1, content='vanishes').json()
    assert second['expires_at'] and not first['expires_at']
    message_id = second['id']
    base = f'/chat/message/{message_id}'
    assert client.post(base + '/react', headers=third, json={'reaction': '🔥'}).status_code == 404
    assert client.post(base + '/react', headers=alice, json={'reaction': '🔥'}).status_code == 200
    assert len(client.post(base + '/react', headers=bob, json={'reaction': '🙌'}).json()['reactions']) == 2
    assert len(client.post(base + '/react', headers=alice, json={'reaction': None}).json()['reactions']) == 1
    assert client.get('/chat/2', headers=third).json() == []
    assert client.get('/chat/conversations/2/ping', headers=alice).json()['streak'] == 1
    with factory.begin() as db:
        db.get(Message, message_id).expires_at = now() - timedelta(seconds=1)
    assert [row['id'] for row in client.get('/chat/2', headers=alice).json()] == [first['id']]
    assert client.post(base + '/react', headers=bob, json={'reaction': '🔥'}).status_code == 404
    with factory() as db:
        purge_expired(db)
        assert db.get(Message, message_id).content == ''


def test_view_once_is_consumed_only_by_the_recipient(api, uploads):
    client, _, alice, bob = pair(api)
    signup(client, username='third', email='third@example.com')
    third = headers(client, 'third')
    photo = upload(client, alice, png())
    message = send(client, alice, 2, media_key=photo, view_once=True)
    assert message.status_code == 200, message.text
    base = f"/chat/message/{message.json()['id']}"
    assert client.post(base + '/view-once', headers=bob).status_code == 409
    assert client.post('/chat/requests/1/accept', headers=bob).status_code == 200
    assert client.get(base + '/media', headers=bob).status_code == 404
    for actor in (alice, third):
        assert client.post(base + '/view-once', headers=actor).status_code == 404
    assert client.post(base + '/view-once', headers=bob).json()['photo']
    assert client.post(base + '/view-once', headers=bob).status_code == 404


def test_shared_post_preview_respects_each_participant_visibility(api):
    client, _, alice, bob = pair(api)
    assert client.put('/users/me/settings', headers=alice, json={'is_private': True}).status_code == 200
    post = client.post('/posts', headers=alice, json={'content': 'private copy'}).json()
    response = send(client, alice, 2, shared_post_id=post['id'])
    assert response.status_code == 200, response.text
    assert response.json()['shared_preview']['title'] == 'private copy'
    assert client.get('/chat/1', headers=bob).json()[0]['shared_preview'] is None


def test_voice_duration_and_private_playback(api, uploads, tmp_path):
    import shutil
    import subprocess
    import pytest

    if not shutil.which('ffmpeg') or not shutil.which('ffprobe'):
        pytest.skip('FFmpeg is required to verify voice pings')
    client, _, alice, bob = pair(api)

    def make_audio(seconds):
        path = tmp_path / f'voice-{seconds}.m4a'
        subprocess.run(['ffmpeg', '-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=440',
                        '-t', str(seconds), '-c:a', 'aac', str(path)], check=True)
        return path.read_bytes()

    invalid = client.post('/chat/media/voice', headers=alice, files={'file': ('long.m4a', make_audio(16), 'audio/mp4')})
    assert invalid.status_code == 422
    uploaded = client.post('/chat/media/voice', headers=alice, files={'file': ('voice.m4a', make_audio(1), 'audio/mp4')})
    assert uploaded.status_code == 201, uploaded.text
    key = uploaded.json()['voice_key']
    assert send(client, bob, 1, voice_key=key).status_code == 422
    message = send(client, alice, 2, voice_key=key)
    assert message.status_code == 200, message.text
    assert client.post('/chat/requests/1/accept', headers=bob).status_code == 200
    path = f"/chat/message/{message.json()['id']}/media"
    playable = client.get(path, headers=bob)
    assert playable.status_code == 200 and playable.headers['content-type'] == 'audio/mp4'
    assert client.get('/uploads/' + key, headers=alice).status_code == 404


def test_live_typing_and_ping_rate_limit(api, monkeypatch):
    client, _, alice, bob = pair(api)
    assert send(client, alice, 2, content='First ping').status_code == 200
    assert client.post('/chat/requests/1/accept', headers=bob).status_code == 200

    with client.websocket_connect('/chat/ws') as alice_ws, client.websocket_connect('/chat/ws') as bob_ws:
        alice_ws.send_json({'token': alice['Authorization'].split()[1]})
        bob_ws.send_json({'token': bob['Authorization'].split()[1]})
        assert alice_ws.receive_json()['event'] == 'chat.ready'
        assert bob_ws.receive_json()['event'] == 'chat.ready'
        alice_ws.send_json({'type': 'typing', 'other_user_id': 2})
        assert bob_ws.receive_json() == {'event': 'conversation.typing', 'conversation_user_id': 1}

    from routers import chat
    from services.security import throttle

    monkeypatch.setattr(chat, 'throttle', lambda db, scope, subject, limit, seconds: throttle(db, scope, subject, 2, seconds))
    assert send(client, alice, 2, content='Second ping').status_code == 200
    assert send(client, alice, 2, content='Too fast').status_code == 429


def test_block_revokes_live_conversation_for_both_peers(api):
    client, _, alice, bob = pair(api)
    message = send(client, alice, 2, content='A private ping').json()
    assert client.post('/chat/requests/1/accept', headers=bob).status_code == 200

    with client.websocket_connect('/chat/ws') as alice_ws, client.websocket_connect('/chat/ws') as bob_ws:
        for socket, auth in ((alice_ws, alice), (bob_ws, bob)):
            socket.send_json({'token': auth['Authorization'].split()[1]})
            assert socket.receive_json()['event'] == 'chat.ready'
        assert client.put('/safety/blocks/1', headers=bob).status_code == 200
        assert alice_ws.receive_json() == {'event': 'conversation.unavailable', 'conversation_user_id': 2}
        assert bob_ws.receive_json() == {'event': 'conversation.unavailable', 'conversation_user_id': 1}
        assert client.get('/chat/2', headers=alice).status_code == 404
        assert client.get('/chat/1', headers=bob).status_code == 404
        assert client.post(f"/chat/message/{message['id']}/react", headers=alice, json={'reaction': '🔥'}).status_code == 404
        assert send(client, alice, 2, content='Blocked').status_code == 404


def test_edit_profile_saves_ping_privacy_with_profile_fields(api):
    client, _, alice, bob = pair(api)
    assert client.put('/users/me', headers=bob, json={'full_name': 'Bob Edited', 'ping_privacy': 'campus_only'}).status_code == 200
    profile = client.get('/users/me', headers=bob).json()
    assert profile['full_name'] == 'Bob Edited'
    assert profile['settings']['ping_privacy'] == 'campus_only'
    assert send(client, alice, 2, content='Wrong campus').status_code == 403
    assert client.put('/users/me', headers=bob, json={'full_name': 'Ignored', 'ping_privacy': 'invalid'}).status_code == 422
    assert client.get('/users/me', headers=bob).json()['full_name'] == 'Bob Edited'
