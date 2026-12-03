import { useCallback, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import * as Location from 'expo-location';
import { useToast } from '../context/ToastContext';

export function useFeedLocation() {
  const toast = useToast();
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
    } catch {
      if (prompt) toast('location unavailable');
    } finally {
      busy.current = false;
    }
  }, [toast]);

  useFocusEffect(useCallback(() => {
    active.current = true;
    void locate(false);
    return () => { active.current = false; };
  }, [locate]));

  return { coordinates, locate };
}
