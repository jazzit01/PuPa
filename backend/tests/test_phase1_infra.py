import asyncio
from contextlib import nullcontext
from io import BytesIO
from unittest.mock import MagicMock

from PIL import Image
import pytest
from sqlalchemy import event

import config
from models import ActivityDay, City, MediaAsset, MediaBlob, Notification, Post
from services import post_media
from services.chat_broker import CHANNEL, ChatBroker
from test_security_foundation import pair
from test_video import clip


@pytest.fixture
def uploads(tmp_path, monkeypatch):
    monkeypatch.setattr(config, 'UPLOAD_DIR', tmp_path)
    monkeypatch.setattr('routers.media.UPLOAD_DIR', tmp_path)
    monkeypatch.setattr(config, 'R2_BUCKET_NAME', '')
    return tmp_path


def png():
    image = BytesIO()
    Image.new('RGB', (16, 16), 'teal').save(image, 'PNG')
    return image.getvalue()


def grant(client, headers, content, mime='image/png', **fields):
    response = client.post('/posts/media/presign', headers=headers,
                           json={'content_type': mime, 'byte_size': len(content), **fields})
    assert response.status_code == 200, response.text
    return response.json()


def upload(client, headers, content, mime='image/png', **fields):
    signed = grant(client, headers, content, mime, **fields)
    response = client.put(signed['upload_url'], headers={**headers, **signed['headers']}, content=content)
    assert response.status_code == 204, response.text
    return signed['media_key']


def test_post_media_notification_commit_or_rollback_together(api, uploads):
    client, factory, alice, bob = pair(api)
    original = client.post('/posts', headers=bob, json={'content': 'original'}).json()
    media_key = upload(client, alice, png())
    assert client.post('/posts', headers=bob, json={'media_key': media_key}).status_code == 403
    with factory() as db:
        assert db.query(MediaAsset).count() == 0
    payload = {'media_key': media_key, 'repost_of_id': original['id']}

    def fail_notification(*args):
        raise RuntimeError('Injected notification failure')

    event.listen(Notification, 'before_insert', fail_notification)
    try:
        with pytest.raises(RuntimeError, match='Injected notification failure'):
            client.post('/posts', headers=alice, json=payload)
    finally:
        event.remove(Notification, 'before_insert', fail_notification)
    with factory() as db:
        assert db.query(Post).count() == 1
        assert db.query(MediaAsset).count() == db.query(Notification).count() == 0
    assert not list(uploads.glob('*.jpg'))

    created = client.post('/posts', headers=alice, json=payload)
    assert created.status_code == 200, created.text
    record = created.json()
    assert client.get(record['image_url'], headers=bob).content.startswith(b'\xff\xd8')
    assert client.post('/posts', headers=alice, json=payload).status_code == 409
    with factory() as db:
        asset = db.get(MediaAsset, record['media_key'])
        assert asset.storage_backend == 'local'
        assert db.query(MediaBlob).count() == 0
        assert db.query(Notification).filter_by(post_id=record['id'], receiver_id=2, type='shoutout').count() == 1
    assert not list((uploads / '.pending').iterdir())


def test_compatibility_upload_defers_metadata_until_attachment(api, uploads, monkeypatch):
    monkeypatch.setattr('routers.posts.UPLOAD_DIR', uploads)
    client, factory, alice, _ = pair(api)
    uploaded = client.post('/posts/upload', headers=alice, files={'file': ('test.png', png(), 'image/png')})
    assert uploaded.status_code == 200
    url = uploaded.json()['url']
    with factory() as db:
        assert db.query(MediaAsset).count() == 0
    assert client.post('/posts', headers=alice, json={'image_url': url, 'city_id': 'absent'}).status_code == 422
    with factory() as db:
        assert db.query(MediaAsset).count() == 0
    assert client.post('/posts', headers=alice, json={'image_url': url}).status_code == 200
    with factory() as db:
        assert db.query(MediaAsset).count() == db.query(Post).count() == 1


@pytest.mark.parametrize(('seconds', 'expected'), [(15, 200), (15.2, 415)])
def test_post_media_probes_real_video_duration(api, uploads, seconds, expected):
    client, factory, alice, _ = pair(api)
    raw = clip(uploads / 'clip.mp4', seconds)
    response = client.post('/posts/media/presign', headers=alice, json={
        'content_type': 'video/mp4', 'byte_size': len(raw), 'duration_seconds': 15.01,
    })
    assert response.status_code == 422
    # A forged duration must still fail when the actual bytes are decoded.
    media_key = upload(client, alice, raw, 'video/mp4', duration_seconds=15)
    result = client.post('/posts', headers=alice, json={'media_key': media_key})
    assert result.status_code == expected, result.text
    with factory() as db:
        assert db.query(MediaAsset).count() == db.query(Post).count() == (expected == 200)
        if expected == 200:
            assert 0 < db.query(MediaAsset).one().duration_seconds <= 15


def test_r2_pipeline_keeps_signed_upload_key_separate_from_published_object(api, monkeypatch):
    client, factory, alice, bob = pair(api)
    monkeypatch.setattr(config, 'R2_BUCKET_NAME', 'private')
    storage = MagicMock()
    monkeypatch.setattr(post_media, 'r2_client', lambda: storage)
    storage.generate_presigned_url.return_value = 'https://storage.invalid/signed'
    raw = png()
    signed = grant(client, alice, raw)
    assert signed['upload_url'].startswith('https://')
    params = storage.generate_presigned_url.call_args.kwargs['Params']
    assert params['Bucket'] == 'private' and params['Key'].startswith('pending/')
    assert params['ContentLength'] == len(raw)
    storage.get_object.return_value = {'Body': BytesIO(raw), 'ContentLength': len(raw)}
    response = client.post('/posts', headers=alice, json={'media_key': signed['media_key']})
    assert response.status_code == 200, response.text
    record = response.json()
    final = storage.put_object.call_args.kwargs
    assert final['Key'] == 'media/' + record['media_key']
    assert storage.delete_object.call_args.kwargs['Key'] == params['Key']
    with factory() as db:
        assert db.get(MediaAsset, record['media_key']).storage_backend == 'r2'
        assert db.query(MediaBlob).count() == 0
    client.put('/users/me/settings', headers=alice, json={'is_private': True})
    assert client.get(record['image_url'], headers=bob).status_code == 404
    assert storage.get_object.call_count == 1


def test_r2_presign_uses_explicit_credentials_without_an_aws_profile(api, monkeypatch, tmp_path):
    from urllib.parse import parse_qs, urlparse

    client, _, alice, _ = pair(api)
    monkeypatch.setenv('AWS_PROFILE', 'unrelated-missing-profile')
    monkeypatch.setenv('AWS_CONFIG_FILE', str(tmp_path / 'missing-aws-config'))
    for name, value in {
        'R2_ACCOUNT_ID': '0' * 32,
        'R2_ACCESS_KEY_ID': 'test-r2-key',
        'R2_SECRET_ACCESS_KEY': 'test-r2-secret',
        'R2_BUCKET_NAME': 'test-media',
    }.items():
        monkeypatch.setattr(config, name, value)
    post_media.r2_client.cache_clear()
    try:
        signed = grant(client, alice, png())
    finally:
        post_media.r2_client.cache_clear()
    url = urlparse(signed['upload_url'])
    query = parse_qs(url.query)
    assert url.scheme == 'https'
    assert url.hostname == f'{config.R2_ACCOUNT_ID}.r2.cloudflarestorage.com'
    assert url.path.startswith('/test-media/pending/')
    assert query['X-Amz-Expires'] == ['900']
    assert query['X-Amz-SignedHeaders'] == ['content-length;content-type;host']
    assert query['X-Amz-Signature']


def test_dynamic_city_campus_and_radius_filters(api):
    client, factory, alice, _ = pair(api)
    with factory.begin() as db:
        db.add(City(id='mumbai', name='Mumbai', center_lat=19.076, center_lng=72.8777))
    assert client.put('/users/me', headers=alice, json={'city_id': 'mumbai', 'campus_id': 23}).status_code == 200
    assert client.get('/users/me', headers=alice).json()['city_id'] == 'mumbai'
    near = {'latitude': 19.08, 'longitude': 72.88, 'campus_id': 23}
    far = {'latitude': 20.2, 'longitude': 73.0, 'campus_id': 23}
    expected = {}
    for geo in (near, far, {**near, 'city_id': 'pune'}, {**near, 'campus_id': 24}):
        post = client.post('/posts', headers=alice, json={'content': 'nearby', **geo})
        entry = client.post('/community/entries', headers=alice,
                            json={'title': 'Campus chat', 'body': 'Join us', 'kind': 'discussion', **geo})
        assert post.status_code == 200 and entry.status_code == 201
        if geo is near:
            expected = {'/posts/feed': post.json()['id'], '/community/entries': entry.json()['id']}
    for path, item_id in expected.items():
        query = {'city_id': 'mumbai', 'campus_id': 23, 'latitude': 19.076, 'longitude': 72.8777, 'radius_km': 5}
        assert [row['id'] for row in client.get(path, headers=alice, params=query).json()] == [item_id]
        assert client.get(path, headers=alice, params={'radius_km': 5}).status_code == 422
    dateline = client.post('/posts', headers=alice, json={'content': 'Across the line', 'latitude': 0, 'longitude': -179.99}).json()
    rows = client.get('/posts/feed', headers=alice, params={'latitude': 0, 'longitude': 179.99, 'radius_km': 5}).json()
    assert [row['id'] for row in rows] == [dateline['id']]
    assert client.post('/posts', headers=alice, json={'content': 'no', 'city_id': 'unknown'}).status_code == 422


def test_gets_are_read_only_and_receipts_are_scoped(api, monkeypatch):
    client, factory, alice, bob = pair(api)
    client.post('/posts', headers=alice, json={'content': 'hello'})
    client.post('/community/entries', headers=alice, json={'title': 'Campus chat', 'body': 'Join us', 'kind': 'discussion'})
    incoming = client.post('/chat/2', headers=alice, json={'content': 'hi'}).json()['id']
    assert client.post('/chat/requests/1/accept', headers=bob).status_code == 200
    outgoing = client.post('/chat/1', headers=bob, json={'content': 'hey'}).json()['id']
    def no_commit(*args):
        raise AssertionError('GET called commit')
    with monkeypatch.context() as context:
        context.setattr(factory.class_, 'commit', no_commit)
        assert client.get('/posts/feed', headers=bob).status_code == 200
        assert client.get('/community/entries', headers=bob).status_code == 200
        assert all(not row['is_read'] for row in client.get('/chat/1', headers=bob).json())
        assert client.get('/chat/unread_count', headers=bob).json()['count'] == 1
    with factory() as db:
        assert db.query(ActivityDay).count() == 0
    for kind in ('feed', 'community', 'feed'):
        assert client.post('/users/me/activity', headers=bob, json={'kind': kind}).status_code == 204
    with factory() as db:
        assert {row.kind for row in db.query(ActivityDay)} == {'feed', 'community'}
    path = '/chat/conversations/1/read'
    body = {'message_ids': [incoming, outgoing, incoming]}
    assert client.post(path, headers=bob, json=body).json() == {'message_ids': [incoming]}
    assert client.post(path, headers=bob, json=body).json() == {'message_ids': []}
    assert client.get('/chat/unread_count', headers=alice).json()['count'] == 1
    assert client.get('/chat/unread_count', headers=bob).json()['count'] == 0


def test_chat_broker_memory_and_two_worker_fanout(monkeypatch):
    async def exercise():
        subscriptions = set()
        deliveries = []

        class Subscription:
            def __init__(self):
                self.queue = asyncio.Queue()
            async def __aenter__(self):
                return self
            async def __aexit__(self, *args):
                subscriptions.discard(self.queue)
            async def subscribe(self, channel):
                assert channel == CHANNEL
                subscriptions.add(self.queue)
            async def listen(self):
                while True:
                    yield await self.queue.get()

        class FakeRedis:
            def pubsub(self):
                return Subscription()
            async def publish(self, channel, data):
                assert channel == CHANNEL
                for queue in subscriptions:
                    await queue.put({'type': 'message', 'data': data})
            async def aclose(self):
                pass

        async def deliver_a(db, user, payload):
            deliveries.append(('a', db, user, payload))
        async def deliver_b(db, user, payload):
            deliveries.append(('b', db, user, payload))

        isolated = ChatBroker('redis://local', deliver_a, lambda: nullcontext(), namespace_key='test-a')
        other = ChatBroker('redis://local', deliver_a, lambda: nullcontext(), namespace_key='test-b')
        assert isolated.channel != other.channel and isolated.channel.startswith(CHANNEL + ':')
        memory = ChatBroker('', deliver_a, lambda: nullcontext('read-session'))
        async with memory.lifespan():
            await memory.publish('write-session', 1, {'event': 'test'})
        assert deliveries == [('a', 'write-session', 1, {'event': 'test'})]
        deliveries.clear()

        monkeypatch.setattr('services.chat_broker.Redis.from_url', lambda *args, **kwargs: FakeRedis())
        first = ChatBroker('redis://local', deliver_a, lambda: nullcontext('read-session'))
        second = ChatBroker('redis://local', deliver_b, lambda: nullcontext('read-session'))
        async with first.lifespan(), second.lifespan():
            await asyncio.sleep(0)
            await first.publish('write-session', 2, {'event': 'test'})
            await asyncio.sleep(0)
        assert deliveries == [('a', 'write-session', 2, {'event': 'test'}),
                              ('b', 'read-session', 2, {'event': 'test'})]
    asyncio.run(exercise())
