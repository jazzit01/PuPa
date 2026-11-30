import { useCallback, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import * as Location from 'expo-location';
import axios from 'axios';
import { API_URL } from '../config';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export function useFeedLocation(enabled = true) {
  const { userToken } = useAuth();
  const toast = useToast();
  const [campus, setCampus] = useState('');
  const [campusId, setCampusId] = useState<number>();
  const [area, setArea] = useState('');
  const [coordinates, setCoordinates] = useState<Location.LocationObjectCoords>();
  const active = useRef(false);
  const busy = useRef(false);

  const locate = useCallback(async (prompt: boolean) => {
    if (busy.current) return;
    busy.current = true;
    try {
      const permission = prompt ? await Location.requestForegroundPermissionsAsync() : await Location.getForegroundPermissionsAsync();
      if (!permission.granted) { if (prompt) toast('location off'); return; }
      const position = (Platform.OS === 'web' ? null : await Location.getLastKnownPositionAsync({ maxAge: 120000, requiredAccuracy: 1000 }))
        ?? await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      if (!active.current) return;
      setCoordinates(position.coords);
      if (Platform.OS === 'web') return;
      const [address] = await Location.reverseGeocodeAsync(position.coords).catch(() => []);
      if (active.current) setArea(address?.district || address?.subregion || address?.city || address?.region || '');
    } catch {
      if (prompt) toast('location unavailable');
    } finally {
      busy.current = false;
    }
  }, [toast]);

  useFocusEffect(useCallback(() => {
    if (!enabled) return;
    active.current = true;
    if (userToken) {
      const request = new AbortController();
      void axios.get(`${API_URL}/users/me`, {
        headers: { Authorization: `Bearer ${userToken}` }, signal: request.signal,
      }).then(({ data }) => { if (!request.signal.aborted) {
          setCampus(data.college_name?.trim() || '');
          setCampusId(data.campus_id || undefined);
        } }).catch(() => {});
      void locate(false);
      return () => { active.current = false; request.abort(); };
    }
    return () => { active.current = false; };
  }, [enabled, locate, userToken]));

  return { area, campus, campusId, coordinates, locate };
}
