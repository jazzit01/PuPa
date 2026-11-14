import { space, radius } from '../design/tokens';
import { useTheme, useStyles } from '../design/Theme';
import { Palette } from '../design/tokens';
import { Text, TouchableOpacity } from '../design/primitives';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { CatalogItem } from '../types/community';
export function CatalogChoice({ label, items, value, onChange, disabled = false }: { label: string; items: CatalogItem[]; value: number | null; onChange: (id: number | null) => void; disabled?: boolean }) {
  const { colors } = useTheme();
  const styles = useStyles(createStyles);

  return <View><Text style={styles.label}>{label}</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
    {[{ id: null, name: 'Any / none' }, ...items].map((item) => <TouchableOpacity accessibilityRole="radio" accessibilityState={{ checked: value === item.id, disabled }} disabled={disabled} key={item.id || 'none'} onPress={() => onChange(item.id)} style={[styles.chip, item.id === value && styles.selected]}><Text style={{ color: item.id === value ? colors.onAccent : colors.link }}>{item.name}</Text></TouchableOpacity>)}
  </ScrollView></View>;
}
export function DateField({ label, value, onChange }: { label: string; value?: Date; onChange: (date?: Date) => void }) {
  const { colors } = useTheme();
  const styles = useStyles(createStyles);

  const [mode, setMode] = useState<'date' | 'time' | null>(null);
  return <View><Text style={styles.label}>{label}</Text><Text>{value ? value.toLocaleString() : 'Not set'}</Text><View style={[styles.row, { flexWrap: 'wrap' }]}>
    <TouchableOpacity onPress={() => setMode('date')}><Text style={styles.link}>Choose date</Text></TouchableOpacity>
    <TouchableOpacity onPress={() => setMode('time')}><Text style={styles.link}>Choose time</Text></TouchableOpacity>
    {value && <TouchableOpacity onPress={() => onChange(undefined)}><Text style={styles.link}>Clear</Text></TouchableOpacity>}
  </View>{mode && <><DateTimePicker value={value || new Date()} mode={mode} onChange={(event, selected) => { setMode(null); if (event.type !== 'dismissed' && selected) onChange(selected); }} /><TouchableOpacity onPress={() => setMode(null)}><Text style={styles.link}>Done</Text></TouchableOpacity></>}</View>;
}
const createStyles = (colors: Palette) => StyleSheet.create({ label: { fontWeight: '700', marginTop: space.gutter, marginBottom: space.md, color: colors.text }, row: { flexDirection: 'row', gap: space.md }, chip: { padding: space.md, backgroundColor: colors.raised, borderRadius: radius.control }, selected: { backgroundColor: colors.accent }, link: { color: colors.link, paddingVertical: space.gutter } });
