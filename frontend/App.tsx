import { useRegisterPush } from './src/hooks/useRegisterPush';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AccountMetadataProvider } from './src/identity/AccountCategoryIcon';
import { SafeAreaView, Text } from './src/design/primitives';
import { Palette, sizes, space, typography } from './src/design/tokens';
import { ThemeProvider, useTheme, useStyles } from './src/design/Theme';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import * as SplashScreen from 'expo-splash-screen';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';

// Contexts
import { AuthProvider, useAuth } from './src/context/AuthContext';
import { ToastProvider } from './src/context/ToastContext';
import { UnreadProvider } from './src/context/UnreadContext';

// Screens
import LoginScreen from './src/screens/LoginScreen';

if (Platform.OS !== 'web') void SplashScreen.preventAutoHideAsync().catch(() => {});

const Stack = createStackNavigator();
const paymentLinking = {
  prefixes: ['wson://', 'https://wson.app'],
  config: { initialRouteName: 'HomeTabs' as const, screens: { HomeTabs: '', PayUCheckout: 'payment-return', PostDetails: { path: 'p/:postId', parse: { postId: Number } }, UserProfile: { path: 'u/:userId', parse: { userId: Number } }, Deals: { path: 'deals/:dealId?', parse: { dealId: Number } } } },
};

// --- 2. The Main Stack Logic ---
function ThemedStatusBar() {
  const { dark } = useTheme();
  return <StatusBar style={dark ? 'light' : 'dark'} />;
}

function AppNavigator() {
  const { colors, dark } = useTheme();
  const styles = useStyles(createStyles);
  const insets = useSafeAreaInsets();
  const { userToken, isLoading, onboardingComplete, connectionMessage } = useAuth();

  useRegisterPush(userToken);

  if (isLoading) {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.accent} />
        <Text style={styles.loadingBrand}>WSON</Text>
        <Text style={styles.loadingText}>Restoring your session…</Text>
      </SafeAreaView>
    );
  }

  return (
    <>
    {connectionMessage && <View pointerEvents="none" style={{ position: 'absolute', bottom: insets.bottom + sizes.navigation + space.gutter, left: space.gutter, right: space.gutter, padding: space.gutter, borderRadius: 12, backgroundColor: colors.raised, zIndex: 1000 }}><Text accessibilityLiveRegion="polite">{connectionMessage}</Text></View>}
    <NavigationContainer key={userToken && onboardingComplete ? 'signed-in' : 'entry'} linking={!userToken || !onboardingComplete ? undefined : paymentLinking} theme={{ dark, colors: { primary: colors.accent, background: colors.background, card: colors.surface, text: colors.text, border: colors.line, notification: colors.danger }, fonts: { regular: { fontFamily: 'System', fontWeight: '400' }, medium: { fontFamily: 'System', fontWeight: '500' }, bold: { fontFamily: 'System', fontWeight: '700' }, heavy: { fontFamily: 'System', fontWeight: '800' } } }}>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {userToken == null ? (
          // AUTH STACK
          <>
            <Stack.Screen name="Login" component={LoginScreen} />
            <Stack.Screen name="Signup" getComponent={() => require('./src/screens/SignupScreen').default} />
            <Stack.Screen name="ForgotPassword" getComponent={() => require('./src/screens/ForgotPasswordScreen').default} />
            <Stack.Screen name="SelectPlan" getComponent={() => require('./src/screens/SelectPlanScreen').default} />
          </>
        ) : !onboardingComplete ? (
          <Stack.Screen name="Onboarding" getComponent={() => require('./src/screens/OnboardingScreen').default} />
        ) : (
          // APP STACK
          <>
            {/* The Tabs are the main entry point */}
            <Stack.Screen name="HomeTabs" getComponent={() => require('./src/navigation/TabNavigator').default} />

            {/* Other Screens pushed on top */}
            <Stack.Screen name="CreatePost" getComponent={() => require('./src/screens/CreatePostScreen').default} />
            <Stack.Screen name="FollowList" getComponent={() => require('./src/screens/FollowListScreen').default} options={{ headerShown: false }} />
            <Stack.Screen name="Comments" getComponent={() => require('./src/screens/PostDetailsScreen').default}
              initialParams={{ commentsOnly: true }} options={{ presentation: 'transparentModal', gestureEnabled: false,
                cardStyle: { backgroundColor: 'transparent' }, animation: 'none' }} />
            <Stack.Screen name="PostDetails" getComponent={() => require('./src/screens/PostDetailsScreen').default} />
            <Stack.Screen name="UserProfile" getComponent={() => require('./src/screens/ProfileScreen').default} />
            <Stack.Screen name="EditProfile" getComponent={() => require('./src/screens/EditProfileScreen').default} />
            <Stack.Screen name="Deals" getComponent={() => require('./src/screens/DealsScreen').default} />
            <Stack.Screen name="DealScan" getComponent={() => require('./src/screens/DealScanScreen').default} />
            <Stack.Screen name="PayUCheckout" getComponent={() => require('./src/screens/PayUCheckoutScreen').default} />
            <Stack.Screen name="SquadChat" getComponent={() => require('./src/screens/SquadChatScreen').default} />
            <Stack.Screen name="StudentVerification" getComponent={() => require('./src/screens/StudentVerificationScreen').default} />
            <Stack.Screen name="Chat" getComponent={() => require('./src/screens/ChatScreen').default} />
            <Stack.Screen name="Inbox" getComponent={() => require('./src/screens/InboxScreen').default} />
            <Stack.Screen name="Notifications" getComponent={() => require('./src/screens/NotificationsScreen').default} />
            <Stack.Screen name="Settings" getComponent={() => require('./src/screens/SettingsScreen').default} />
            <Stack.Screen name="Safety" getComponent={() => require('./src/screens/SafetyScreen').default} />
            <Stack.Screen name="Community" getComponent={() => require('./src/screens/CommunityScreen').default} />
            <Stack.Screen name="CommunityDetail" getComponent={() => require('./src/screens/CommunityDetailScreen').default} />
            <Stack.Screen name="TopicFeed" getComponent={() => require('./src/screens/TopicFeedScreen').default} />
            <Stack.Screen name="HotspotArea" getComponent={() => require('./src/screens/HotspotAreaScreen').default} />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
    </>
  );
}

// --- 3. Root App Component ---
export default function App() {
  useEffect(() => {
    // The React loading or login screen can render while the network is unavailable.
    if (Platform.OS !== 'web') void SplashScreen.hideAsync().catch(() => {});
  }, []);

  return (
    <SafeAreaProvider><ThemeProvider><ThemedStatusBar /><AuthProvider>
      <AccountMetadataProvider><UnreadProvider><ToastProvider>
        <AppNavigator />
      </ToastProvider></UnreadProvider></AccountMetadataProvider>
    </AuthProvider></ThemeProvider></SafeAreaProvider>
  );
}

const createStyles = (colors: Palette) => StyleSheet.create({
  loadingContainer: {
    flex: 1,
    backgroundColor: colors.background,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: space.gutter,
  },
  loadingBrand: {
    marginTop: space.gutter,
    fontSize: typography.brand.fontSize,
    fontWeight: '900',
    color: colors.accent,
    letterSpacing: -0.8,
  },
  loadingText: {
    marginTop: 8,
    fontSize: typography.label.fontSize,
    color: colors.muted,
  },
});
