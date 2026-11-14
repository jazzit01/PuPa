import React, { useState } from 'react';
import { Image as ImageMetadata, ImageProps, Platform } from 'react-native';
import MediaImage from './MediaImage';
import { loadedMediaRatio, mediaRatio, sizes } from '../design/tokens';
/** Display the full original. Protected media still uses MediaImage's scoped auth. */
export default function ContentImage({ style, onLoad, source, ...props }: ImageProps) {
  const [ratio, setRatio] = useState(1);
  return <MediaImage {...props} source={source} resizeMode="contain" style={[style, { width: '100%', height: undefined, aspectRatio: ratio, maxHeight: sizes.mediaMaxHeight }]} onLoad={event => {
    setRatio(loadedMediaRatio(event.nativeEvent));
    // RN-web's bubbled load event may omit dimensions; its metadata loader can
    // read the cached image. Android uses the native load payload without another request.
    const item = Array.isArray(source) ? source[0] : source;
    if (Platform.OS === 'web' && item && typeof item !== 'number' && item.uri) {
      ImageMetadata.getSize(item.uri, (width, height) => setRatio(mediaRatio(width, height)), () => {});
    }
    onLoad?.(event);
  }} />;
}
