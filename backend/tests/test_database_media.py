"""Legacy media stays playable after switching new writes to object/file storage."""
from models import MediaAsset, MediaBlob, Post, User
from test_security_foundation import pair


def test_existing_media_blob_supports_private_ranges_and_staff_review(api):
    client, factory, alice, bob = pair(api)
    content = b'0123456789abcdef' * 4
    url = '/uploads/legacy.jpg'
    with factory.begin() as db:
        db.add(MediaAsset(filename='legacy.jpg', owner_id=1, content_type='image/jpeg', byte_size=len(content)))
        db.flush()
        db.add(MediaBlob(filename='legacy.jpg', content=content))
        post = Post(user_id=1, image_url=url)
        db.add(post)
        db.flush()
        post_id = post.id
    full = client.get(url, headers=bob)
    assert full.status_code == 200 and full.content == content and 'no-store' in full.headers['cache-control']
    part = client.get(url, headers={**bob, 'Range': 'bytes=0-15'})
    assert part.status_code == 206 and part.content == content[:16]
    assert part.headers['content-range'] == f'bytes 0-15/{len(content)}'
    assert client.head(url, headers=bob).headers['content-length'] == str(len(content))
    assert client.get(url, headers={**bob, 'Range': 'bytes=999999-'}).status_code == 416
    assert client.get(url, headers={**bob, 'Range': 'bytes=0-1,4-5'}).status_code == 416
    assert client.get(url, headers={**bob, 'Range': 'bytes=-10'}).content == content[-10:]
    client.put('/users/me/settings', headers=alice, json={'is_private': True})
    assert client.get(url, headers=bob).status_code == 404
    assert client.get(url).status_code == 401
    with factory.begin() as db:
        db.get(User, 2).role = 'admin'
    review = client.get(f'/admin/api/posts/{post_id}/media', headers=bob)
    assert review.status_code == 200 and review.content == content
