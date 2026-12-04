import axios from 'axios';
import type { ImagePickerAsset } from 'expo-image-picker';
import { API_URL } from '../config';

export async function uploadMedia(asset: ImagePickerAsset, token: string | null, video = false) {
  const body = asset.file ?? await (await fetch(asset.uri)).blob();
  const headers = { Authorization: `Bearer ${token}` };
  const { data: grant } = await axios.post(`${API_URL}/posts/media/presign`, {
    content_type: asset.mimeType || body.type || (video ? 'video/mp4' : 'image/jpeg'),
    byte_size: body.size, duration_seconds: video && asset.duration ? asset.duration / 1000 : undefined,
  }, { headers });
  const local = grant.upload_url.startsWith('/');
  const response = await fetch(local ? API_URL + grant.upload_url : grant.upload_url, {
    method: grant.method, headers: local ? { ...grant.headers, ...headers } : grant.headers, body,
  });
  if (!response.ok) throw new Error('Upload failed');
  return grant.media_key as string;
}
