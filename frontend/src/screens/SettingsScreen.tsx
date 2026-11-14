import AppearanceControl from '../design/AppearanceControl';
import { useTheme, useStyles } from '../design/Theme';
import { Palette } from '../design/tokens';
import { SafeAreaView, Text, TextInput, TouchableOpacity } from '../design/primitives';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Platform, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Lock, LogOut, ShieldCheck, Sparkles, UserRound } from 'lucide-react-native';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { API_URL } from '../config';

type SettingsState = {
  is_private: boolean;
  show_college_public: boolean;
  allow_message_requests: boolean;
};

const DEFAULT_SETTINGS: SettingsState = {
  is_private: false,
  show_college_public: true,
  allow_message_requests: true,
};

export default function SettingsScreen({ navigation, route }: any) {
  const { colors } = useTheme();
  const styles = useStyles(createStyles);

  const { logout, userToken } = useAuth();
  const [profile, setProfile] = useState<any>(route?.params?.existingProfile || null);
  const [settings, setSettings] = useState<SettingsState>(DEFAULT_SETTINGS);
  const [screenLoading, setScreenLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<keyof SettingsState | ''>('');
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordLoading, setPasswordLoading] = useState(false);

  const validatePassword = (password: string) => /^(?=.*[0-9])(?=.*[a-zA-Z]).{8,}$/.test(password);

  const fetchSettings = useCallback(async () => {
    setScreenLoading(true);
    try {
      const [profileRes, settingsRes] = await Promise.all([
        axios.get(`${API_URL}/users/me`, {
          headers: { Authorization: `Bearer ${userToken}` },
        }),
        axios.get(`${API_URL}/users/me/settings`, {
          headers: { Authorization: `Bearer ${userToken}` },
        }),
      ]);

      setProfile(profileRes.data);
      setSettings(settingsRes.data);
    } catch (error) {
      console.log('Settings load error');
      Alert.alert('Error', 'Could not load your settings.');
    } finally {
      setScreenLoading(false);
    }
  }, [userToken]);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  const updateSetting = async (key: keyof SettingsState, value: boolean) => {
    const previous = settings[key];
    setSettings((prev) => ({ ...prev, [key]: value }));
    setSavingKey(key);

    try {
      const response = await axios.put(
        `${API_URL}/users/me/settings`,
        { [key]: value },
        { headers: { Authorization: `Bearer ${userToken}` } }
      );
      setSettings(response.data);
    } catch (error) {
      console.log('Settings update error');
      setSettings((prev) => ({ ...prev, [key]: previous }));
      Alert.alert('Error', 'Could not update this setting.');
    } finally {
      setSavingKey('');
    }
  };

  const handleChangePassword = async () => {
    if (!oldPassword || !newPassword || !confirmPassword) {
      Alert.alert('Missing Fields', 'Please fill in all password fields.');
      return;
    }
    if (newPassword !== confirmPassword) {
      Alert.alert('Password Mismatch', 'New password and confirmation must match.');
      return;
    }
    if (oldPassword === newPassword) {
      Alert.alert('Invalid Password', 'Your new password should be different from the current one.');
      return;
    }
    if (!validatePassword(newPassword)) {
      Alert.alert('Weak Password', 'Use at least 8 characters with both letters and numbers.');
      return;
    }

    setPasswordLoading(true);
    try {
      await axios.put(
        `${API_URL}/users/password`,
        { old_password: oldPassword, new_password: newPassword },
        { headers: { Authorization: `Bearer ${userToken}` } }
      );
      Alert.alert('Password Updated', 'Please log in again with your new password.');
      logout();
    } catch (error: any) {
      const message = error.response?.data?.detail || 'Failed to update password.';
      Alert.alert('Error', message);
    } finally {
      setPasswordLoading(false);
    }
  };

  const handleDeleteAccount = () => {
    Alert.alert(
      'Deactivate Account?',
      'Your account and posts will be hidden and sessions revoked. Data is retained for moderation and recovery; this does not permanently erase your history.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Deactivate',
          style: 'destructive',
          onPress: async () => {
            try {
              await axios.delete(`${API_URL}/users/me`, {
                headers: { Authorization: `Bearer ${userToken}` },
              });
              logout();
              Alert.alert('Account Deleted', 'Your account has been removed.');
            } catch (error) {
              Alert.alert('Error', 'Could not delete your account.');
            }
          },
        },
      ]
    );
  };

  if (screenLoading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.accent} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.navBar}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.navTitle}>Settings</Text>
        <View style={styles.navSpacer} />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <AppearanceControl />


        <Text style={styles.sectionHeader}>Profile</Text>
        <View style={styles.card}>
          <TouchableOpacity
            style={styles.linkRow}
            // @ts-ignore
            onPress={() => navigation.navigate('EditProfile', { existingProfile: profile })}
          >
            <View style={styles.linkRowLeft}>
              <UserRound size={18} color={colors.text} />
              <View>
                <Text style={styles.rowLabel}>Edit Profile</Text>
                <Text style={styles.rowHint}>Update your photo, bio, handle, and campus details.</Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </TouchableOpacity>
        </View>

        <TouchableOpacity onPress={() => navigation.navigate('Safety')} accessibilityRole="button">
          <Text style={styles.sectionHeader}>Safety: follow requests and blocked accounts →</Text>
        </TouchableOpacity>
        <Text style={styles.sectionHeader}>Privacy</Text>
        <View style={styles.card}>
          <View style={styles.settingRow}>
            <View style={styles.settingCopy}>
              <Text style={styles.rowLabel}>Private Profile</Text>
              <Text style={styles.rowHint}>Only followers can see your full profile and posts.</Text>
            </View>
            <View style={styles.switchWrap}>
              {savingKey === 'is_private' ? <ActivityIndicator size="small" color={colors.accent} /> : null}
              <Switch
                value={settings.is_private}
                onValueChange={(value) => updateSetting('is_private', value)}
                trackColor={{ false: colors.muted, true: colors.accent }}
                thumbColor={settings.is_private ? colors.accent : colors.onAccent}
              />
            </View>
          </View>

          <View style={styles.divider} />

          <View style={styles.settingRow}>
            <View style={styles.settingCopy}>
              <Text style={styles.rowLabel}>Show College Publicly</Text>
              <Text style={styles.rowHint}>Display your college on your profile for everyone.</Text>
            </View>
            <View style={styles.switchWrap}>
              {savingKey === 'show_college_public' ? <ActivityIndicator size="small" color={colors.accent} /> : null}
              <Switch
                value={settings.show_college_public}
                onValueChange={(value) => updateSetting('show_college_public', value)}
                trackColor={{ false: colors.muted, true: colors.accent }}
                thumbColor={settings.show_college_public ? colors.accent : colors.onAccent}
              />
            </View>
          </View>

          <View style={styles.divider} />

          <View style={styles.settingRow}>
            <View style={styles.settingCopy}>
              <Text style={styles.rowLabel}>Allow Message Requests</Text>
              <Text style={styles.rowHint}>Turn this off to accept messages only from your circle.</Text>
            </View>
            <View style={styles.switchWrap}>
              {savingKey === 'allow_message_requests' ? <ActivityIndicator size="small" color={colors.accent} /> : null}
              <Switch
                value={settings.allow_message_requests}
                onValueChange={(value) => updateSetting('allow_message_requests', value)}
                trackColor={{ false: colors.muted, true: colors.accent }}
                thumbColor={settings.allow_message_requests ? colors.accent : colors.onAccent}
              />
            </View>
          </View>
        </View>

        <Text style={styles.sectionHeader}>Security</Text>
        <View style={styles.card}>
          <View style={styles.securityHeader}>
            <Lock size={16} color={colors.text} />
            <Text style={styles.securityTitle}>Change Password</Text>
          </View>

          <TextInput
            style={styles.input}
            placeholder="Current password"
            secureTextEntry
            value={oldPassword}
            onChangeText={setOldPassword}
          />
          <TextInput
            style={styles.input}
            placeholder="New password"
            secureTextEntry
            value={newPassword}
            onChangeText={setNewPassword}
          />
          <TextInput
            style={styles.input}
            placeholder="Confirm new password"
            secureTextEntry
            value={confirmPassword}
            onChangeText={setConfirmPassword}
          />

          <TouchableOpacity style={styles.primaryButton} onPress={handleChangePassword} disabled={passwordLoading}>
            {passwordLoading ? <ActivityIndicator color={colors.onAccent} /> : <Text style={styles.primaryButtonText}>Update Password</Text>}
          </TouchableOpacity>
        </View>

        <Text style={styles.sectionHeader}>Session</Text>
        <View style={styles.card}>
          <TouchableOpacity style={styles.linkRow} onPress={logout}>
            <View style={styles.linkRowLeft}>
              <LogOut size={18} color={colors.text} />
              <View>
                <Text style={styles.rowLabel}>Log Out</Text>
                <Text style={styles.rowHint}>Sign out from this device and return to login.</Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </TouchableOpacity>
        </View>

        <Text style={styles.sectionHeader}>Danger Zone</Text>
        <View style={[styles.card, styles.dangerCard]}>
          <View style={styles.dangerTop}>
            <Sparkles size={16} color={colors.danger} />
            <Text style={styles.dangerTitle}>Delete Account</Text>
          </View>
          <Text style={styles.dangerText}>This permanently removes your profile, posts, and all account data.</Text>
          <TouchableOpacity style={styles.dangerButton} onPress={handleDeleteAccount}>
            <Text style={styles.dangerButtonText}>Delete Forever</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (colors: Palette) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface,
    paddingTop: 0,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.raised,
  },
  navTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.text,
  },
  navSpacer: {
    width: 40,
  },
  content: {
    padding: 16,
    paddingBottom: 40,
  },
  heroCard: {
    borderRadius: 12,
    padding: 18,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    marginBottom: 18,
  },
  heroBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: colors.raised,
  },
  heroBadgeText: {
    marginLeft: 6,
    color: colors.accent,
    fontWeight: '800',
    fontSize: 12,
  },
  heroTitle: {
    marginTop: 14,
    fontSize: 26,
    lineHeight: 31,
    fontWeight: '700',
    color: colors.text,
  },
  heroText: {
    marginTop: 8,
    fontSize: 14,
    lineHeight: 21,
    color: colors.muted,
  },
  heroFooter: {
    marginTop: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  heroHandle: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.text,
  },
  heroMeta: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.muted,
  },
  sectionHeader: {
    marginBottom: 10,
    marginLeft: 4,
    fontSize: 12,
    fontWeight: '700',
    color: colors.muted,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    marginBottom: 18,
    overflow: 'hidden',
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  linkRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  rowLabel: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.text,
    marginLeft: 12,
  },
  rowHint: {
    marginTop: 4,
    marginLeft: 12,
    fontSize: 12,
    lineHeight: 18,
    color: colors.muted,
    maxWidth: 240,
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  settingCopy: {
    flex: 1,
    paddingRight: 12,
  },
  switchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  divider: {
    height: 1,
    backgroundColor: colors.raised,
    marginLeft: 16,
  },
  securityHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  securityTitle: {
    marginLeft: 10,
    fontSize: 15,
    fontWeight: '800',
    color: colors.text,
  },
  input: {
    marginHorizontal: 16,
    marginTop: 14,
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    fontSize: 15,
    color: colors.text,
  },
  primaryButton: {
    margin: 16,
    marginTop: 16,
    minHeight: 48,
    borderRadius: 16,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: {
    color: colors.onAccent,
    fontSize: 14,
    fontWeight: '700',
  },
  dangerCard: {
    borderColor: colors.line,
  },
  dangerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  dangerTitle: {
    marginLeft: 8,
    fontSize: 15,
    fontWeight: '700',
    color: colors.danger,
  },
  dangerText: {
    marginTop: 8,
    paddingHorizontal: 16,
    fontSize: 13,
    lineHeight: 20,
    color: colors.danger,
  },
  dangerButton: {
    margin: 16,
    minHeight: 46,
    borderRadius: 16,
    backgroundColor: colors.raised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dangerButtonText: {
    color: colors.danger,
    fontSize: 14,
    fontWeight: '700',
  },
});
