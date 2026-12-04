import { useEffect } from 'react';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import axios from 'axios';
import { API_URL } from '../config';

export function useRegisterPush(userToken: string | null) {
  useEffect(() => {
    const projectId = process.env.EXPO_PUBLIC_EAS_PROJECT_ID || Constants.easConfig?.projectId;
    if (!userToken || Platform.OS === 'web' || !projectId || Constants.appOwnership === 'expo') return;
    const controller = new AbortController();
    async function register() {
      const Notifications = await import('expo-notifications');
      if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync('default', {
        name: 'WSON activity', importance: Notifications.AndroidImportance.DEFAULT,
      });
      if (controller.signal.aborted) return;
      const current = await Notifications.getPermissionsAsync();
      const permission = current.granted || !current.canAskAgain ? current : await Notifications.requestPermissionsAsync();
      if (!permission.granted || controller.signal.aborted || !projectId) return;
      const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
      if (!controller.signal.aborted) await axios.post(`${API_URL}/users/push-token`, { token }, {
        headers: { Authorization: `Bearer ${userToken}` }, signal: controller.signal,
      });
    }
    void register().catch(() => {});
    return () => controller.abort();
  }, [userToken]);
}
