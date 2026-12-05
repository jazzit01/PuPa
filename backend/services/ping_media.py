"""Private chat objects and bounded voice transcoding."""
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from uuid import uuid4

from fastapi import HTTPException
import config
from services.post_media import encode_image, get_pending, r2_client, store_media

VOICE_LIMIT = 2 * 1024 * 1024


def photo(grant, owner_id):
    if grant['mime'] not in {'image/jpeg', 'image/png', 'image/webp'}:
        raise HTTPException(415, 'Choose a photo')
    raw = get_pending(grant)
    if len(raw) != grant['size']:
        raise HTTPException(422, 'Upload size differs from the grant')
    data = encode_image(raw)
    if len(data) > 8 * 1024 * 1024:
        raise HTTPException(413, 'Photo too large')
    asset = store_media(f'ping-{uuid4().hex}.jpg', 'image/jpeg', data, owner_id)
    asset.upload_id = grant['key']
    return asset


def voice(raw, owner_id):
    with TemporaryDirectory(prefix='wson-ping-voice-') as directory:
        source = Path(directory) / 'input'
        output = Path(directory) / 'voice.m4a'
        source.write_bytes(raw)
        # Recorders emit an MPEG-4 container on native and WebM in supported browsers.
        container = 'mov' if raw[4:8] == b'ftyp' else 'matroska' if raw[:4] == bytes.fromhex('1a45dfa3') else None
        if not container:
            raise HTTPException(415, 'Unsupported voice format')
        input_args = ['-protocol_whitelist', 'file,pipe', '-f', container]
        if container == 'mov':
            input_args += ['-enable_drefs', '0']
        try:
            info = subprocess.run(['ffprobe', '-v', 'error', *input_args, '-show_entries',
                                   'format=duration:stream=codec_type', '-of', 'json', str(source)],
                                  capture_output=True, check=True, timeout=8)
            metadata = json.loads(info.stdout)
            streams = metadata.get('streams', [])
            if len(streams) != 1 or streams[0]['codec_type'] != 'audio':
                raise ValueError()
            duration = metadata.get('format', {}).get('duration')
            if duration is not None and not 0 < float(duration) <= 15:
                raise ValueError()
            # Limit decoding and check actual output duration for WebM recorder files without duration metadata.
            subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', *input_args, '-i', str(source), '-t', '15.5',
                            '-map_metadata', '-1', '-vn', '-ac', '1', '-ar', '24000', '-c:a', 'aac', '-threads', '1', str(output)],
                           capture_output=True, check=True, timeout=10)
            measured = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration',
                                       '-of', 'default=noprint_wrappers=1:nokey=1', str(output)],
                                      capture_output=True, check=True, timeout=5)
            if not 0 < float(measured.stdout) <= 15:
                raise ValueError()
        except FileNotFoundError:
            raise HTTPException(503, 'Voice processing unavailable') from None
        except (ValueError, KeyError, subprocess.SubprocessError):
            raise HTTPException(422, 'Record a voice ping of 15 seconds or less') from None
        return store_media(f'ping-{uuid4().hex}.m4a', 'audio/mp4', output.read_bytes(), owner_id)


def photo_bytes(asset):
    try:
        if asset.storage_backend == 'r2':
            body = r2_client().get_object(Bucket=config.R2_BUCKET_NAME, Key=f'media/{asset.filename}')['Body']
            try:
                return body.read(8 * 1024 * 1024 + 1)
            finally:
                body.close()
        with (config.UPLOAD_DIR / asset.filename).open('rb') as source:
            return source.read(8 * 1024 * 1024 + 1)
    except Exception:
        raise HTTPException(503, 'Photo unavailable') from None
