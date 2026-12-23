import React from 'react';
import { View } from 'react-native';
import { Button, SafeAreaView, Text } from '../design/primitives';
import { useTheme } from '../design/Theme';
import { space, typography } from '../design/tokens';

function Fallback({ onRetry }: { onRetry: () => void }) {
  const { colors } = useTheme();
  return (
    <SafeAreaView style={{ justifyContent: 'center' }}>
      <View accessibilityLiveRegion="assertive" style={{ padding: space.lg, gap: space.md, alignItems: 'center' }}>
        <Text accessibilityRole="header" style={{ ...typography.title, color: colors.accent }}>WSON</Text>
        <Text style={typography.heading}>Something went wrong</Text>
        <Text style={{ ...typography.body, color: colors.muted, textAlign: 'center' }}>
          This screen hit an unexpected problem. You're still signed in and nothing you've posted was lost.
        </Text>
        <Button title="Try again" onPress={onRetry} />
      </View>
    </SafeAreaView>
  );
}

/** Last-resort guard: a rendering crash shows a recovery screen instead of a blank app. */
export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { failed: boolean; attempt: number }> {
  state = { failed: false, attempt: 0 };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    // No remote crash reporting is configured; keep a local trace for development builds and logcat.
    console.error('WSON screen error', error?.message, info?.componentStack?.split('\n').slice(0, 6).join('\n'));
  }

  retry = () => this.setState((state) => ({ failed: false, attempt: state.attempt + 1 }));

  render() {
    if (this.state.failed) return <Fallback onRetry={this.retry} />;
    // Re-keying remounts the subtree so a retry starts from a clean state.
    return <React.Fragment key={this.state.attempt}>{this.props.children}</React.Fragment>;
  }
}
