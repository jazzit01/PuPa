from datetime import datetime, timedelta, timezone

from models import CatalogItem, PulseStory, User
from test_security_foundation import pair
from test_phase1_infra import png, upload, uploads
from test_phase4 import launch, setup_business


def test_pulse_expiry_views_and_owner_deletion(api, uploads):
    client, factory, alice, bob = pair(api)
    media_key = upload(client, alice, png())
    created = client.post('/pulse', headers=alice, json={'text_content': 'Campus pulse', 'media_key': media_key})
    assert created.status_code == 201, created.text
    story = created.json()
    lifetime = datetime.fromisoformat(story['expires_at']) - datetime.fromisoformat(story['created_at'])
    assert abs(lifetime.total_seconds() - 86400) < 2
    assert client.get('/pulse/active', headers=bob).json()[0]['viewed'] is False
    assert client.get(story['media_url'], headers=bob).status_code == 200
    assert client.post(f"/pulse/{story['id']}/view", headers=bob).status_code == 200
    assert client.get('/pulse/active', headers=bob).json()[0]['viewed'] is True
    assert client.delete(f"/pulse/{story['id']}", headers=bob).status_code == 404
    with factory.begin() as db:
        db.get(PulseStory, story['id']).expires_at = datetime.now(timezone.utc) - timedelta(seconds=1)
    assert client.get('/pulse/active', headers=bob).json() == []
    assert client.get(story['media_url'], headers=bob).status_code == 404
    assert client.post(f"/pulse/{story['id']}/view", headers=bob).status_code == 404
    assert client.delete(f"/pulse/{story['id']}", headers=alice).status_code == 204


def test_poll_quote_and_feed_tabs(api):
    client, factory, alice, bob = pair(api)
    with factory.begin() as db:
        db.add(CatalogItem(id=1, kind='college', name='Test campus'))
        db.flush()
        for uid in (1, 2):
            user = db.get(User, uid)
            user.student_campus_id = 1
            user.student_verified_at = datetime.now(timezone.utc)
    created = client.post('/posts', headers=alice, json={'content': 'Lunch?', 'poll': {'options': ['Tea', 'Coffee']}})
    assert created.status_code == 200, created.text
    post_id = created.json()['id']
    vote = f'/posts/{post_id}/vote'
    assert client.post(vote, headers=bob, json={'option_index': 0}).json()['counts'] == [1, 0]
    assert client.post(vote, headers=bob, json={'option_index': 0}).json()['total'] == 1
    assert client.post(vote, headers=bob, json={'option_index': 1}).status_code == 409
    quote = client.post('/posts', headers=bob, json={'content': 'Coffee for me', 'repost_of_id': post_id})
    assert quote.status_code == 200, quote.text
    assert quote.json()['original_post']['id'] == post_id
    assert client.get('/posts/feed?tab=following', headers=bob).json() == []
    assert client.post('/users/1/follow', headers=bob).status_code == 200
    assert [post['id'] for post in client.get('/posts/feed?tab=following', headers=bob).json()] == [post_id]
    for tab in ('campus', 'for_you'):
        assert {post['id'] for post in client.get(f'/posts/feed?tab={tab}', headers=bob).json()} == {post_id, quote.json()['id']}
    assert client.post(f'/posts/{post_id}/shoutout', headers=bob).status_code == 200
    feed = client.get('/feed?tab=following', headers=alice).json()
    assert feed == []
    next_page = client.get(f"/feed?tab=campus&before_id={quote.json()['id']}", headers=bob).json()
    assert [post['id'] for post in next_page] == [post_id]
    own_posts = client.get('/feed?tab=campus', headers=bob).json()
    assert any(post['original_post'] and post['original_post']['id'] == post_id and not post['content'] for post in own_posts)


def test_shared_deal_claims_are_independent_and_respect_stock_and_expiry(api):
    from models import Deal
    from test_auth import signup
    from test_security_foundation import headers

    client, factory, student, business = setup_business(api)
    signup(client, username='friend', email='friend@example.com')
    friend = headers(client, 'friend')
    signup(client, username='third', email='third@example.com')
    third = headers(client, 'third')

    # Legacy merchant clients may still send the retired field.
    deal = launch(client, business, squad_size=3, max_claims=2)
    path = f"/deals/{deal['id']}"
    assert 'squad_size' not in deal
    assert client.get(path, headers=friend).json()['claims_count'] == 0
    first = client.post(path + '/claim', headers=student)
    second = client.post(path + '/claim', headers=friend)
    assert first.status_code == second.status_code == 201
    assert first.json()['qr_token'] != second.json()['qr_token']
    assert client.get('/deals/wallet', headers=friend).json() == [second.json()]
    assert client.post(path + '/claim', headers=third).status_code == 409
    assert client.post(path + '/claim', headers=student).json() == first.json()
    assert client.post('/deals/redeem', headers=business, json={'qr_token': first.json()['qr_token']}).status_code == 200

    expiring = launch(client, business)
    with factory.begin() as db:
        db.get(Deal, expiring['id']).expires_at = datetime.now(timezone.utc) - timedelta(seconds=1)
    assert client.get(f"/deals/{expiring['id']}", headers=friend).status_code == 404
    assert client.post(f"/deals/{expiring['id']}/claim", headers=friend).status_code == 409


def test_campus_scope_and_push_tokens_are_account_bound(api):
    client, factory, alice, bob = pair(api)
    assert client.get('/feed?tab=campus', headers=alice).json() == []
    assert client.post('/users/push-token', headers=alice, json={'token': 'invalid'}).status_code == 422
    token = 'ExpoPushToken[synthetic-registration]'
    assert client.post('/users/push-token', headers=alice, json={'token': token}).status_code == 200
    assert client.post('/users/push-token', headers=bob, json={'token': token}).status_code == 200
    from models import PushToken
    with factory() as db:
        assert db.get(PushToken, token).user_id == 2
