import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { CatalogItem } from '../types/community';
export function CatalogChoice({ label, items, value, onChange, disabled = false }: { label: string; items: CatalogItem[]; value: number | null; onChange: (id: number | null) => void; disabled?: boolean }) {
  return <View><Text style={styles.label}>{label}</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
    {[{ id: null, name: 'Any / none' }, ...items].map((item) => <TouchableOpacity accessibilityRole="radio" accessibilityState={{ selected: value === item.id, disabled }} disabled={disabled} key={item.id || 'none'} onPress={() => onChange(item.id)} style={[styles.chip, item.id === value && styles.selected]}><Text style={{ color: item.id === value ? '#fff' : '#007367' }}>{item.name}</Text></TouchableOpacity>)}
  </ScrollView></View>;
}
export function DateField({ label, value, onChange }: { label: string; value?: Date; onChange: (date?: Date) => void }) {
  const [mode, setMode] = useState<'date' | 'time' | null>(null);
  return <View><Text style={styles.label}>{label}</Text><Text>{value ? value.toLocaleString() : 'Not set'}</Text><View style={styles.row}>
    <TouchableOpacity onPress={() => setMode('date')}><Text style={styles.link}>Choose date</Text></TouchableOpacity>
    <TouchableOpacity onPress={() => setMode('time')}><Text style={styles.link}>Choose time</Text></TouchableOpacity>
    {value && <TouchableOpacity onPress={() => onChange(undefined)}><Text style={styles.link}>Clear</Text></TouchableOpacity>}
  </View>{mode && <><DateTimePicker value={value || new Date()} mode={mode} onChange={(event, selected) => { setMode(null); if (event.type !== 'dismissed' && selected) onChange(selected); }} /><TouchableOpacity onPress={() => setMode(null)}><Text style={styles.link}>Done</Text></TouchableOpacity></>}</View>;
}
const styles = StyleSheet.create({ label: { fontWeight: '700', marginTop: 16, marginBottom: 10, color: '#244438' }, row: { flexDirection: 'row', gap: 10 }, chip: { padding: 12, backgroundColor: '#e5f2ec', borderRadius: 22 }, selected: { backgroundColor: '#007367' }, link: { color: '#007367', paddingVertical: 14 } });
