import React from 'react';
import { Ionicons } from '@expo/vector-icons';
import { sizes } from './tokens';
/** Glyph geometry stays fixed while labels scale; Android font padding cannot shift its baseline. */
export function Icon({ size = sizes.icon, style, ...props }: React.ComponentProps<typeof Ionicons>) {
  return <Ionicons {...props} size={size} allowFontScaling={false} style={[{ lineHeight: size, includeFontPadding: false, textAlign: 'center', textAlignVertical: 'center' }, style]} />;
}
