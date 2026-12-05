import { space } from '../design/tokens';
import { useTheme } from '../design/Theme';
import React from 'react';
import { Platform, Text, View } from 'react-native';
import Constants from 'expo-constants';
import MapView, { MapViewProps, Circle, Marker, PROVIDER_GOOGLE as GOOGLE } from 'react-native-maps';
export type NativeMapHandle = MapView;
export { Circle, Marker };
export const PROVIDER_GOOGLE = Platform.OS === 'android' ? GOOGLE : undefined;
export const MAP_SELECTION_AVAILABLE = Platform.OS !== 'android' || Constants.appOwnership === 'expo' || !!Constants.expoConfig?.extra?.nativeMapsConfigured;
export default React.forwardRef<MapView, MapViewProps>(function ConfiguredMap(props, ref) {
  const { colors } = useTheme();
  if (!MAP_SELECTION_AVAILABLE) return <View style={[props.style, { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.raised, padding: space.xl }]}>
    <Text style={{ color: colors.text, textAlign: 'center' }}>Map tiles need a configured test API key. You can still browse the real aggregated activity list below.</Text>
  </View>;
  return <MapView {...props} ref={ref} />;
});
