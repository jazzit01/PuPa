"""Notification delivery and recipient isolation, using an isolated test database."""
import pytest
from models import Notification
from test_security_foundation import pair


@pytest.mark.parametrize('action,payload,kind', [
    ('praise', None, 'like'),
    ('reaction', {'reaction': 'like'}, 'like'),
    ('comment', {'content': 'Great post'}, 'comment'),
])
def test_post_activity_persists_and_lists_without_https_redirect(api, action, payload, kind):
    client, factory, alice, bob = pair(api)
    post = client.post('/posts/', headers=alice, json={'content': 'A campus update'}).json()
    result = client.post(f"/posts/{post['id']}/{action}", headers=bob, json=payload)
    assert result.status_code == 200, result.text
    with factory() as db:
        notification = db.query(Notification).one()
        assert (notification.receiver_id, notification.sender_id, notification.type) == (1, 2, kind)
        assert notification.post_id == post['id'] and not notification.is_read
    assert client.get('/notifications/unread_count', headers=alice).json() == {'count': 1}
    # Render terminates HTTPS; the app server sees HTTP with forwarded HTTPS headers.
    # A slash redirect must never downgrade this request to HTTP on Android.
    for path in ['/notifications/', '/notifications']:
        response = client.get(path, headers={**alice, 'Host': 'wson-staging.onrender.com',
                                            'X-Forwarded-Proto': 'https'}, follow_redirects=False)
        assert response.status_code == 200, response.headers.get('location', response.text)
        rows = response.json()
        assert len(rows) == 1 and rows[0]['type'] == kind
        assert rows[0]['sender_username'] == 'bob' and rows[0]['post_id'] == post['id']
    assert client.get('/notifications/', headers=bob).json() == []
    assert client.get('/notifications/unread_count', headers=bob).json() == {'count': 0}
    notification_id = rows[0]['id']
    assert client.post(f'/notifications/{notification_id}/read', headers=bob).status_code == 404
    assert client.get('/notifications/unread_count', headers=alice).json() == {'count': 1}
    for _ in range(2):
        assert client.post(f'/notifications/{notification_id}/read', headers=alice).status_code == 200
    assert client.get('/notifications/unread_count', headers=alice).json() == {'count': 0}
    assert client.get('/notifications/', headers=alice).json()[0]['is_read'] is True


def test_self_activity_excluded_and_mark_all_is_recipient_scoped(api):
    client, factory, alice, bob = pair(api)
    post_a = client.post('/posts/', headers=alice, json={'content': 'Alice post'}).json()['id']
    post_b = client.post('/posts/', headers=bob, json={'content': 'Bob post'}).json()['id']
    for owner, post in [(alice, post_a), (bob, post_b)]:
        assert client.post(f'/posts/{post}/reaction', headers=owner, json={'reaction': 'like'}).status_code == 200
        assert client.post(f'/posts/{post}/comment', headers=owner, json={'content': 'My own comment'}).status_code == 200
    with factory() as db:
        assert db.query(Notification).count() == 0
    for actor, post in [(bob, post_a), (alice, post_b)]:
        assert client.post(f'/posts/{post}/reaction', headers=actor, json={'reaction': 'like'}).status_code == 200
        # Updating a reaction must not send another notification.
        assert client.post(f'/posts/{post}/reaction', headers=actor, json={'reaction': 'fire'}).status_code == 200
        assert client.post(f'/posts/{post}/comment', headers=actor, json={'content': 'Hello'}).status_code == 200
    assert client.get('/notifications/unread_count', headers=alice).json() == {'count': 2}
    assert client.post('/notifications/mark_all_read', headers=alice).status_code == 200
    assert client.get('/notifications/unread_count', headers=alice).json() == {'count': 0}
    assert all(row['is_read'] for row in client.get('/notifications/', headers=alice).json())
    assert client.get('/notifications/unread_count', headers=bob).json() == {'count': 2}
    assert client.get('/notifications').status_code == 401
