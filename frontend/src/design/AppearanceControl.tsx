import React from 'react';
import { View } from 'react-native';
import { useTheme } from './Theme';
import { Text, TouchableOpacity } from './primitives';
import { typography } from './tokens';
export default function AppearanceControl() {
  const { colors, preference, setPreference } = useTheme();
  return <View style={{ paddingVertical: 16, gap: 12 }}>
    <Text style={typography.heading}>Appearance</Text>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {(['system', 'light', 'dark'] as const).map(value => <TouchableOpacity key={value} accessibilityRole="radio" accessibilityState={{ checked: preference === value }} accessibilityLabel={`${value} appearance`} onPress={() => setPreference(value)} style={{ flexGrow: 1, paddingHorizontal: 12, borderRadius: 12, alignItems: 'center', backgroundColor: preference === value ? colors.accent : colors.raised }}>
        <Text style={{ ...typography.label, color: preference === value ? colors.onAccent : colors.text }}>{value.charAt(0).toUpperCase() + value.slice(1)}</Text>
      </TouchableOpacity>)}
    </View>
  </View>;
}
