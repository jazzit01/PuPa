import React, { useState } from 'react';
import { ImageProps } from 'react-native';
import MediaImage from './MediaImage';
import { mediaRatio } from '../design/tokens';
/** Display the full original. Protected media still uses MediaImage's scoped auth. */
export default function ContentImage({ style, onLoad, ...props }: ImageProps) {
  const [ratio, setRatio] = useState(1);
  return <MediaImage {...props} resizeMode="contain" style={[style, { width: '100%', height: undefined, aspectRatio: ratio, maxHeight: 480 }]} onLoad={event => {
    setRatio(mediaRatio(event.nativeEvent.source.width, event.nativeEvent.source.height));
    onLoad?.(event);
  }} />;
}
