from pathlib import Path
import shutil
import subprocess
import pytest
from fastapi import Request
from test_security_foundation import pair


@pytest.fixture
def media_dir(monkeypatch, tmp_path):
    import routers.posts, routers.media
    monkeypatch.setattr(routers.posts, 'UPLOAD_DIR', tmp_path)
    monkeypatch.setattr(routers.media, 'UPLOAD_DIR', tmp_path)
    return tmp_path


def clip(path, duration):
    if not shutil.which('ffmpeg'):
        pytest.skip('ffmpeg is required for real video integration tests')
    subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-f', 'lavfi', '-i',
        f'color=c=teal:s=64x64:d={duration}', '-c:v', 'libx264', '-threads', '2', str(path)], check=True)
    return path.read_bytes()


def test_short_video_upload_post_playback_range_and_privacy(api, media_dir):
    client, factory, alice, bob = pair(api)
    payload = clip(media_dir / 'source.mp4', 1)
    uploaded = client.post('/posts/upload-video', headers=alice, files={'file': ('fake.txt', payload, 'text/plain')})
    assert uploaded.status_code == 200, uploaded.text
    data = uploaded.json()
    assert 0 < data['duration_seconds'] <= 15
    url = data['url']
    assert client.get(url).status_code == 401
    assert client.get(url, headers=bob).status_code == 404
    assert client.post('/posts/', headers=bob, json={'video_url': url}).status_code == 403
    assert client.post('/posts/', headers=alice, json={'image_url': url}).status_code == 422
    post = client.post('/posts/', headers=alice, json={'video_url': url})
    assert post.status_code == 200 and post.json()['video_url'] == url
    result = client.get(url, headers={**bob, 'Range': 'bytes=0-15'})
    assert result.status_code == 206 and len(result.content) == 16
    assert result.headers['content-type'] == 'video/mp4'
    client.put('/users/me/settings', headers=alice, json={'is_private': True})
    assert client.get(url, headers=bob).status_code == 404
    assert client.get(url, headers=alice).status_code == 200


@pytest.mark.parametrize('duration,expected', [(15, 200), (15.2, 415), (16, 415)])
def test_fifteen_second_cap_is_enforced_from_actual_media(api, media_dir, duration, expected):
    client, factory, alice, _ = pair(api)
    raw = clip(media_dir / 'source.mp4', duration)
    result = client.post('/posts/upload-video', headers=alice, files={'file': ('clip.mp4', raw, 'video/mp4')})
    assert result.status_code == expected, result.text
    if expected == 200:
        assert 0 < result.json()['duration_seconds'] <= 15
    else:
        assert not list(media_dir.glob('????????-*.mp4'))


def test_fake_and_oversized_video_uploads_are_rejected(api, media_dir):
    client, factory, alice, _ = pair(api)
    for fake in (b'not media', b'#EXTM3U\nhttp://example.com/private.mp4'):
        assert client.post('/posts/upload-video', headers=alice, files={'file': ('clip.mp4', fake, 'video/mp4')}).status_code == 415
    assert client.post('/posts/upload-video', headers=alice, files={'file': ('clip.mp4', b'x' * (20 * 1024 * 1024 + 1), 'video/mp4')}).status_code == 413


def test_anonymous_upload_is_rejected_before_form_parsing(api, monkeypatch):
    client, _ = api
    def unexpected(*args, **kwargs):
        raise AssertionError('Anonymous body must not be parsed')
    monkeypatch.setattr(Request, 'form', unexpected)
    assert client.post('/posts/upload', content=b'untrusted bytes').status_code == 401
    assert client.post('/posts/upload-video', content=b'untrusted bytes').status_code == 401


def test_total_chunked_body_limit_returns_413(api):
    client, factory, alice, _ = pair(api)
    def chunks():
        for _ in range(25):
            yield b'x' * (1024 * 1024)
    response = client.post('/posts/upload-video', headers={**alice, 'Content-Type': 'multipart/form-data; boundary=not-a-real-form'}, content=chunks())
    assert response.status_code == 413


def test_video_concurrency_is_bounded_and_slots_release_after_failure():
    import asyncio
    from fastapi import HTTPException
    from services.video import video_processing_slot
    async def exercise():
        try:
            async with video_processing_slot():
                async with video_processing_slot():
                    with pytest.raises(HTTPException) as error:
                        async with video_processing_slot():
                            raise AssertionError('Excess video processing must not start')
                    assert error.value.status_code == 429
                    raise RuntimeError('Simulated decoder failure')
        except RuntimeError:
            pass
        async with video_processing_slot():
            async with video_processing_slot():
                pass
    asyncio.run(exercise())
