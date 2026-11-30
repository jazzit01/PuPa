"""Bounded local video inspection/transcoding. Network and external data references are disabled."""
from pathlib import Path
import json
import math
import shutil
import subprocess
import tempfile
from fastapi import HTTPException


def probe(path):
    result = subprocess.run(['ffprobe', '-v', 'error', '-protocol_whitelist', 'file,pipe', '-f', 'mov',
        '-enable_drefs', '0', '-show_entries', 'format=duration:stream=codec_type,width,height,duration',
        '-of', 'json', str(path)], capture_output=True, timeout=15, check=True)
    return json.loads(result.stdout)


def encode_video(raw, destination, max_seconds):
    if not shutil.which('ffmpeg') or not shutil.which('ffprobe'):
        raise HTTPException(503, 'Video processing is unavailable')
    try:
        with tempfile.TemporaryDirectory(prefix='wson-video-') as temp:
            source = Path(temp) / 'input.mov'; source.write_bytes(raw)
            metadata = probe(source)
            videos = [s for s in metadata.get('streams', []) if s.get('codec_type') == 'video']
            durations = [float(metadata.get('format', {}).get('duration', 0))]
            durations.extend(float(s.get('duration', 0)) for s in metadata.get('streams', []))
            if len(videos) != 1 or not all(math.isfinite(d) and 0 <= d <= max_seconds for d in durations) or max(durations) <= 0:
                raise ValueError('Video exceeds duration limit or lacks one video stream')
            video = videos[0]
            if not (0 < min(video.get('width', 0), video.get('height', 0)) <= 1080 and max(video.get('width', 0), video.get('height', 0)) <= 1920):
                raise ValueError('Video exceeds resolution limit')
            subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-y', '-protocol_whitelist', 'file,pipe',
                '-f', 'mov', '-enable_drefs', '0', '-i', str(source), '-map', '0:v:0', '-map', '0:a:0?',
                '-map_metadata', '-1', '-map_chapters', '-1', '-t', str(max_seconds - 0.1), '-threads', '2',
                '-vf', "scale=w='min(1280,iw)':h='min(720,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2,fps=30",
                '-c:v', 'libx264', '-preset', 'fast', '-crf', '26', '-pix_fmt', 'yuv420p',
                '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', str(destination)],
                capture_output=True, timeout=30, check=True)
            duration = float(probe(destination)['format']['duration'])
            if not 0 < duration <= max_seconds or destination.stat().st_size > 20 * 1024 * 1024:
                raise ValueError('Encoded video exceeds limits')
            return duration
    except (subprocess.SubprocessError, ValueError, KeyError, OSError, json.JSONDecodeError):
        destination.unlink(missing_ok=True)
        raise HTTPException(415, f'Use a valid MP4/MOV video up to {max_seconds} seconds and 1080p')


# Reject excess work before reading/spooling an authenticated video body.
# Bounded workers protect API responsiveness and memory; callers can retry later.
import asyncio
from contextlib import asynccontextmanager
import config
_processing_slots = asyncio.Semaphore(1 if config.APP_ENV == 'staging' else 2)


@asynccontextmanager
async def video_processing_slot():
    if _processing_slots.locked():
        raise HTTPException(429, 'Video processing is busy. Please retry shortly.', headers={'Retry-After': '10'})
    await _processing_slots.acquire()
    try:
        yield
    finally:
        _processing_slots.release()
