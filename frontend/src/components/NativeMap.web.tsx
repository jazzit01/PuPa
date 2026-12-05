import { space } from '../design/tokens';
import { useTheme } from '../design/Theme';
import React from 'react';
import { Text, View } from 'react-native';
// Browser discovery keeps its real hotspot list; native maps require the Android/iOS app.
export default React.forwardRef<any, any>(function BrowserMap({ style }, _ref) {
  const { colors } = useTheme();
  return <View style={[style, { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.raised, padding: space.xl }]}>
    <Text style={{ color: colors.text, textAlign: 'center' }}>Interactive maps are available in the Android and iOS app. Browser testing supports the real activity list.</Text>
  </View>;
});
export function Marker(_props: any) { return null; }
export const PROVIDER_GOOGLE = undefined;
export const MAP_SELECTION_AVAILABLE = false;
export function Circle(_props: any) { return null; }
