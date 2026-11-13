from io import BytesIO
from pathlib import Path
import pytest
from PIL import Image
import config
from models import MediaAsset, MediaBlob, User
from test_security_foundation import pair


def upload(client, headers):
    image = BytesIO(); Image.new('RGB', (32,32), 'teal').save(image, 'PNG')
    return client.post('/posts/upload', headers=headers, files={'file':('photo.png',image.getvalue(),'image/png')})


def test_database_media_survives_deleted_tempfiles_and_keeps_privacy(api, monkeypatch, tmp_path):
    import routers.posts
    monkeypatch.setattr(config, 'MEDIA_STORAGE', 'database')
    monkeypatch.setattr(routers.posts, 'UPLOAD_DIR', tmp_path)
    client, factory, alice, bob = pair(api)
    result = upload(client, alice)
    assert result.status_code == 200
    url = result.json()['url']
    assert not list(tmp_path.iterdir())
    assert client.get(url, headers=bob).status_code == 404
    post = client.post('/posts/', headers=alice, json={'content':'Test persisted media','image_url':url}).json()
    full = client.get(url, headers=bob)
    assert full.status_code == 200 and 'no-store' in full.headers['cache-control']
    part = client.get(url, headers={**bob,'Range':'bytes=0-15'})
    assert part.status_code == 206 and part.content == full.content[:16]
    assert part.headers['content-range'] == f'bytes 0-15/{len(full.content)}'
    assert client.head(url, headers=bob).headers['content-length'] == str(len(full.content))
    assert client.get(url, headers={**bob,'Range':'bytes=999999-'}).status_code == 416
    assert client.get(url, headers={**bob,'Range':'bytes=0-1,4-5'}).status_code == 416
    assert client.get(url, headers={**bob,'Range':'bytes=-10'}).content == full.content[-10:]
    client.put('/users/me/settings', headers=alice, json={'is_private':True})
    assert client.get(url, headers=bob).status_code == 404
    assert client.get(url).status_code == 401
    with factory() as db:
        db.get(User, 2).role='admin';db.commit()
    review = client.get(f'/admin/api/posts/{post["id"]}/media', headers=bob)
    assert review.status_code == 200 and review.content == full.content


def test_database_budget_rejects_without_orphan_assets_or_tempfiles(api, monkeypatch, tmp_path):
    import routers.posts
    monkeypatch.setattr(config, 'MEDIA_STORAGE', 'database')
    monkeypatch.setattr(config, 'MEDIA_DATABASE_LIMIT_BYTES', 1000)
    monkeypatch.setattr(routers.posts, 'UPLOAD_DIR', tmp_path)
    client, factory, alice, _ = pair(api)
    assert upload(client, alice).status_code == 200
    assert upload(client, alice).status_code == 507
    assert not list(tmp_path.iterdir())
    with factory() as db:
        assert db.query(MediaAsset).count() == 1
        assert db.query(MediaBlob).count() == 1


def test_real_short_video_persists_in_database_and_supports_protected_ranges(api, monkeypatch, tmp_path):
    import routers.posts
    from test_video import clip
    scratch = tmp_path / 'scratch'; scratch.mkdir()
    monkeypatch.setattr(config, 'MEDIA_STORAGE', 'database')
    monkeypatch.setattr(routers.posts, 'UPLOAD_DIR', scratch)
    client, factory, alice, bob = pair(api)
    raw = clip(tmp_path / 'source.mp4', 1)
    uploaded = client.post('/posts/upload-video', headers=alice, files={'file':('clip.mp4',raw,'video/mp4')})
    assert uploaded.status_code == 200
    url = uploaded.json()['url']
    assert 0 < uploaded.json()['duration_seconds'] <= 8
    assert not list(scratch.iterdir())
    scratch.rmdir()  # Ephemeral disk contents are gone.
    assert client.get(url, headers=bob).status_code == 404
    assert client.post('/posts/', headers=alice, json={'video_url':url}).status_code == 200
    result = client.get(url, headers={**bob,'Range':'bytes=0-63'})
    assert result.status_code == 206 and len(result.content) == 64
    assert result.headers['content-type'] == 'video/mp4'
    client.put('/safety/blocks/2', headers=alice)
    assert client.get(url, headers=bob).status_code == 404


def test_postgres_concurrent_uploads_cannot_exceed_shared_media_budget(api, monkeypatch, tmp_path):
    from concurrent.futures import ThreadPoolExecutor
    from threading import Barrier
    from fastapi import HTTPException
    from services.media_storage import persist_asset, used_bytes
    client, factory, alice, bob = pair(api)
    with factory() as db:
        if db.bind.dialect.name != 'postgresql':
            pytest.skip('Real PostgreSQL required for advisory-lock concurrency')
    monkeypatch.setattr(config, 'MEDIA_STORAGE', 'database')
    monkeypatch.setattr(config, 'MEDIA_DATABASE_LIMIT_BYTES', 1000)
    files = [tmp_path / f'{i}.jpg' for i in range(2)]
    for path in files: path.write_bytes(b'X' * 700)
    barrier = Barrier(2)
    def store(index):
        with factory() as db:
            barrier.wait(timeout=5)
            try:
                persist_asset(db, MediaAsset(filename=f'parallel-{index}.jpg', owner_id=index+1, content_type='image/jpeg', byte_size=700), files[index])
                return 200
            except HTTPException as error:
                db.rollback()
                return error.status_code
    with ThreadPoolExecutor(max_workers=2) as pool:
        outcomes = list(pool.map(store, [0,1]))
    assert sorted(outcomes) == [200,507]
    with factory() as db:
        assert used_bytes(db) == 700 and db.query(MediaBlob).count() == 1
