from models import User, Message, Notification
from test_auth import signup
from test_security_foundation import pair, headers


def test_following_feed_and_onboarding_roundtrip(api):
    client, factory, alice, bob = pair(api)
    first = client.post('/posts/', headers=bob, json={'content': '#python hello'}).json()['id']
    assert client.get('/posts/feed?mode=following', headers=alice).json() == []
    assert client.post('/users/2/follow', headers=alice).json()['status'] == 'followed'
    second = client.post('/posts/', headers=bob, json={'content': 'newer'}).json()['id']
    result = client.get('/posts/feed?mode=following&limit=1', headers=alice)
    assert [row['id'] for row in result.json()] == [second]
    assert [row['id'] for row in client.get(f'/posts/feed?mode=following&before_id={second}', headers=alice).json()] == [first]
    assert client.get('/posts/feed?mode=invalid', headers=alice).status_code == 422
    assert client.get('/users/me/onboarding', headers=alice).json()['complete'] is False
    assert client.put('/users/me/onboarding', headers=alice, json={'topics': ['admin']}).status_code == 422
    assert client.put('/users/me/onboarding', headers=alice, json={'college_name': 'Pune College', 'topics': ['python', '#ai', 'python']}).status_code == 200
    result = client.get('/users/me/onboarding', headers=alice).json()
    assert result['complete'] is True and set(result['topics']) == {'python', 'ai'}
    assert result['college_name'] == 'Pune College'
    assert client.get('/users/me', headers=alice).json()['onboarding_complete'] is True


def test_blocking_hides_content_search_chat_notifications_and_follow_graph(api):
    client, factory, alice, bob = pair(api)
    pid = client.post('/posts/', headers=bob, json={'content': 'public'}).json()['id']
    client.post('/users/1/follow', headers=bob)
    client.post('/posts/' + str(pid) + '/praise', headers=alice)
    assert client.post('/chat/1', headers=bob, json={'content': 'hello'}).status_code == 200
    assert client.get('/chat/unread_count', headers=alice).json()['count'] == 1
    assert client.put('/safety/blocks/2', headers=alice).status_code == 200
    assert client.get('/users/2', headers=alice).status_code == 404
    assert client.get('/users/1', headers=bob).status_code == 404
    assert client.get('/users/search/bob', headers=alice).json() == []
    assert client.get('/posts/feed', headers=alice).json() == []
    assert client.get('/chat/2', headers=alice).status_code == 404
    assert client.post('/chat/1', headers=bob, json={'content': 'bypass'}).status_code == 404
    assert client.get('/chat/unread_count', headers=alice).json()['count'] == 0
    assert client.get('/chat/inbox', headers=alice).json() == []
    assert client.get('/notifications/', headers=bob).json() == []
    assert client.post('/users/1/follow', headers=bob).status_code == 404
    assert client.get('/safety/blocks', headers=alice).json() == [{'id': 2, 'username': 'bob'}]
    client.delete('/safety/blocks/2', headers=alice)
    assert client.get('/users/2', headers=alice).json()['is_following'] is False


def test_message_send_retry_is_idempotent_and_replies_are_scoped(api):
    client, factory, alice, bob = pair(api)
    signup(client, username='carol', email='carol@example.com')
    payload = {'content': 'hello', 'client_id': 'stable-send-id'}
    first = client.post('/chat/2', headers=alice, json=payload)
    second = client.post('/chat/2', headers=alice, json=payload)
    assert first.status_code == second.status_code == 200
    assert first.json()['id'] == second.json()['id']
    assert client.post('/chat/3', headers=alice, json=payload).status_code == 409
    pid = first.json()['id']
    assert client.post('/chat/3', headers=alice, json={'content': 'leak', 'reply_to_id': pid}).status_code == 422
    assert client.post('/chat/requests/1/accept', headers=bob).status_code == 200
    assert client.post('/chat/1', headers=bob, json={'content': 'reply', 'reply_to_id': pid}).status_code == 200
    assert client.get('/chat/2', headers=alice).json()[0]['timestamp'].endswith('+00:00')
    assert client.get('/chat/inbox', headers=alice).json()[0]['last_message'] == 'reply'
    assert client.delete(f'/chat/message/{pid}', headers=alice).status_code == 200
    assert len(client.get('/chat/2', headers=alice).json()) == 1
    assert len(client.get('/chat/1', headers=bob).json()) == 2
    assert client.post('/chat/2', headers=alice, json=payload).status_code == 409
    with factory() as db:
        assert db.query(Message).count() == 2


def test_message_permissions_cannot_be_bypassed_by_sender_following_recipient(api):
    client, factory, alice, bob = pair(api)
    client.put('/users/me/settings', headers=bob, json={'allow_message_requests': False})
    client.post('/users/2/follow', headers=alice)
    assert client.post('/chat/2', headers=alice, json={'content': 'unwanted'}).status_code == 403
    client.post('/users/1/follow', headers=bob)
    assert client.post('/chat/2', headers=alice, json={'content': 'accepted'}).status_code == 200


def test_socket_merge_events_read_receipts_reaction_clear_and_revocation(api):
    client, factory, alice, bob = pair(api)
    with client.websocket_connect('/chat/ws') as socket_alice, client.websocket_connect('/chat/ws') as socket_bob:
        socket_alice.send_json({'token': alice['Authorization'].split()[1]})
        socket_bob.send_json({'token': bob['Authorization'].split()[1]})
        assert socket_alice.receive_json()['event'] == 'chat.ready'
        assert socket_bob.receive_json()['event'] == 'chat.ready'
        message = client.post('/chat/2', headers=alice, json={'content': 'live', 'client_id': 'live-1'}).json()
        assert socket_alice.receive_json()['conversation_user_id'] == 2
        assert socket_bob.receive_json()['conversation_user_id'] == 1
        history = client.get('/chat/1', headers=bob).json()
        assert history[0]['is_read'] is False
        assert client.post('/chat/requests/1/accept', headers=bob).status_code == 200
        assert socket_alice.receive_json()['event'] == 'conversation.settings'
        assert client.post('/chat/conversations/1/read', headers=bob, json={'message_ids': [message['id']]}).status_code == 200
        read = socket_alice.receive_json()
        assert read['event'] == 'conversation.read' and read['message_ids'] == [message['id']]
        for reaction in ('❤️', None):
            assert client.post(f"/chat/message/{message['id']}/react", headers=bob, json={'reaction': reaction}).status_code == 200
            a, b = socket_alice.receive_json(), socket_bob.receive_json()
            assert a['conversation_user_id'] == 2 and b['conversation_user_id'] == 1
            assert a['reaction'] == b['reaction'] == reaction
        client.post('/auth/logout', headers=alice)
        socket_alice.send_json({'type': 'ping'})
        assert socket_alice.receive()['code'] == 4401


def test_private_follow_request_can_be_cancelled_and_declined(api):
    client, factory, alice, bob = pair(api)
    client.put('/users/me/settings', headers=alice, json={'is_private': True})
    assert client.post('/users/1/follow', headers=bob).json()['status'] == 'requested'
    assert client.get('/users/1', headers=bob).json()['follow_requested'] is True
    assert client.post('/users/1/follow', headers=bob).json()['status'] == 'request_cancelled'
    assert client.get('/safety/follow-requests', headers=alice).json() == []
    client.post('/users/1/follow', headers=bob)
    client.delete('/safety/follow-requests/2', headers=alice)
    assert client.get('/users/1', headers=bob).json()['follow_requested'] is False


def test_existing_public_follow_never_grants_private_access_without_owner_consent(api):
    client, factory, alice, bob = pair(api)
    assert client.post('/users/1/follow', headers=bob).json()['status'] == 'followed'
    pid = client.post('/posts/', headers=alice, json={'content': 'A private thought'}).json()['id']
    assert client.get(f'/posts/{pid}', headers=bob).status_code == 200
    client.put('/users/me/settings', headers=alice, json={'is_private': True})
    assert client.get(f'/posts/{pid}', headers=bob).status_code == 404
    assert client.get('/users/1', headers=bob).json()['posts_locked'] is True
    assert client.get('/users/me', headers=bob).json()['stats']['following'] == 0
    assert client.get('/users/2/following', headers=bob).json() == []
    assert client.get('/safety/follow-requests', headers=alice).json() == [{'id': 2, 'username': 'bob'}]
    assert client.put('/safety/follow-requests/2', headers=alice).status_code == 200
    assert client.get(f'/posts/{pid}', headers=bob).status_code == 200


def test_blocked_comment_author_cannot_be_targeted_through_a_shared_post(api):
    client, factory, alice, bob = pair(api)
    signup(client, username='carol', email='carol@example.com')
    carol = headers(client, 'carol')
    pid = client.post('/posts/', headers=carol, json={'content': 'Shared public post'}).json()['id']
    cid = client.post(f'/posts/{pid}/comment', headers=bob, json={'content': 'Comment'}).json()['comment_id']
    client.put('/safety/blocks/2', headers=alice)
    assert client.get(f'/posts/{pid}/comments', headers=alice).json() == []
    assert client.post(f'/posts/comments/{cid}/praise', headers=alice).status_code == 404
    assert client.post(f'/posts/{pid}/comment', headers=alice, json={'content': 'Bypass', 'parent_id': cid}).status_code == 404
    assert client.post('/safety/reports', headers=alice, json={'target_type': 'user', 'target_id': 2, 'reason': 'Report after blocking'}).status_code == 201
