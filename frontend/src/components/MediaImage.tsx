import React from 'react';
import { Image as NativeImage, ImageProps, ImageURISource } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { API_URL } from '../config';

/** Auth headers are attached only to our protected media, never external image hosts. */
export default function MediaImage({ source, ...props }: ImageProps) {
  const { userToken } = useAuth();
  const authorize = (item: ImageURISource): ImageURISource => {
    if (!item.uri || !userToken) return item;
    try {
      const url = new URL(item.uri);
      const base = new URL(API_URL);
      if (url.origin === base.origin && url.pathname.startsWith('/uploads/')) {
        return { ...item, cache: 'reload', headers: { ...item.headers, Authorization: `Bearer ${userToken}` } };
      }
    } catch { /* Local picker URIs are not remote API requests. */ }
    return item;
  };
  const protectedSource = typeof source === 'number' || !source
    ? source : Array.isArray(source) ? source.map(authorize) : authorize(source);
  return <NativeImage {...props} source={protectedSource} />;
}
