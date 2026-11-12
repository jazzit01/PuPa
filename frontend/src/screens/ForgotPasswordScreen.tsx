import React from 'react';
import { 
  StyleSheet, Text, View, TouchableOpacity,
  KeyboardAvoidingView, Platform
} from 'react-native';

interface Props {
  navigation: any;
}

export default function ForgotPasswordScreen({ navigation }: Props) {

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.container}>
      <View style={styles.formContainer}>
        
        <Text style={styles.logo}>PuPa</Text>
        <Text style={styles.subtitle}>Password recovery is temporarily unavailable</Text>
        <Text style={styles.instruction}>
          We are adding secure account verification. If you are signed in, change your password in Settings using your current password.
        </Text>

        <TouchableOpacity onPress={() => navigation.goBack()} style={{ marginTop: 20 }}>
          <Text style={styles.footerText}>
            Remembered it? <Text style={{color: '#008080', fontWeight: 'bold'}}>Login</Text>
          </Text>
        </TouchableOpacity>

      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff', justifyContent: 'center', padding: 20 },
  formContainer: { width: '100%', maxWidth: 400, alignSelf: 'center' },
  logo: { fontSize: 40, fontWeight: 'bold', color: '#008080', textAlign: 'center', marginBottom: 5 },
  subtitle: { fontSize: 18, color: '#333', textAlign: 'center', marginBottom: 10, fontWeight: '600' },
  instruction: { fontSize: 14, color: '#666', textAlign: 'center', marginBottom: 30, lineHeight: 20 },
  infoCard: {
    backgroundColor: '#F7FAFA',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E4EFEF',
    padding: 16,
    marginBottom: 22,
  },
  infoTitle: { fontSize: 14, fontWeight: '700', color: '#222', marginBottom: 6 },
  infoText: { fontSize: 13, lineHeight: 19, color: '#667085' },
  inputContainer: { marginBottom: 20 },
  label: { fontSize: 14, color: '#333', marginBottom: 8, fontWeight: '600' },
  input: { backgroundColor: '#F5F5F5', borderRadius: 12, padding: 15, fontSize: 16, borderWidth: 1, borderColor: '#E0E0E0' },
  button: { backgroundColor: '#008080', padding: 18, borderRadius: 30, alignItems: 'center', marginTop: 10 },
  buttonText: { color: '#fff', fontSize: 18, fontWeight: 'bold' },
  footerText: { textAlign: 'center', color: '#888', fontSize: 16 },
});
