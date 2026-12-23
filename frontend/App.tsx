import { AccountMetadataProvider } from './src/identity/AccountCategoryIcon';
import { SafeAreaView, Text, TouchableOpacity } from './src/design/primitives';
import { Palette, space, typography } from './src/design/tokens';
import { ThemeProvider, useTheme, useStyles } from './src/design/Theme';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { ActivityIndicator, StyleSheet } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';

// Contexts
import { AuthProvider, useAuth } from './src/context/AuthContext';
import { UnreadProvider } from './src/context/UnreadContext';
import { FeedbackProvider } from './src/feedback/Feedback';
import { ErrorBoundary } from './src/feedback/ErrorBoundary';

// Screens
import LoginScreen from './src/screens/LoginScreen';

const Stack = createStackNavigator();

// --- 2. The Main Stack Logic ---
function ThemedStatusBar() {
  const { dark } = useTheme();
  return <StatusBar style={dark ? 'light' : 'dark'} />;
}

function AppNavigator() {
  const { colors, dark } = useTheme();
  const styles = useStyles(createStyles);
  const { userToken, isLoading, onboardingComplete, connectionMessage, connectionError, retryConnection } = useAuth();

  if (isLoading || connectionError) {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        {isLoading && <ActivityIndicator size="large" color={colors.accent} />}
        <Text style={styles.loadingBrand}>WSON</Text>
        <Text style={styles.loadingText}>{connectionError || connectionMessage || "Restoring your session…"}</Text>
        {connectionError && <TouchableOpacity accessibilityRole="button" onPress={retryConnection}><Text style={{ color: colors.link, padding: 20, fontWeight: '700' }}>Retry connection</Text></TouchableOpacity>}
      </SafeAreaView>
    );
  }

  return (
    <NavigationContainer theme={{ dark, colors: { primary: colors.accent, background: colors.background, card: colors.surface, text: colors.text, border: colors.line, notification: colors.danger }, fonts: { regular: { fontFamily: 'System', fontWeight: '400' }, medium: { fontFamily: 'System', fontWeight: '500' }, bold: { fontFamily: 'System', fontWeight: '700' }, heavy: { fontFamily: 'System', fontWeight: '800' } } }}>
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
            <Stack.Screen name="PostDetails" getComponent={() => require('./src/screens/PostDetailsScreen').default} />
            <Stack.Screen name="UserProfile" getComponent={() => require('./src/screens/ProfileScreen').default} />
            <Stack.Screen name="EditProfile" getComponent={() => require('./src/screens/EditProfileScreen').default} />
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
  );
}

/** Toasts, offline notice and the free-host wake-up message share one bottom stack. */
function FeedbackHost({ children }: { children: React.ReactNode }) {
  const { isLoading, connectionError, connectionMessage } = useAuth();
  // The startup screen already shows the wake-up message itself.
  return <FeedbackProvider statusMessage={isLoading || connectionError ? null : connectionMessage}>{children}</FeedbackProvider>;
}

// --- 3. Root App Component ---
export default function App() {
  return (
    <SafeAreaProvider><ThemeProvider><ThemedStatusBar /><AuthProvider>
      <AccountMetadataProvider><UnreadProvider>
        <FeedbackHost><ErrorBoundary><AppNavigator /></ErrorBoundary></FeedbackHost>
      </UnreadProvider></AccountMetadataProvider>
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
