import { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert } from 'react-native';
import { useAppDispatch } from '../hooks/useAppDispatch';
import { useAppSelector } from '../hooks/useAppSelector';
import { loginSuccess, setLoading, setError } from '../stores/authSlice';
import { authService } from '../services/authService';
import { useRouter } from 'expo-router';
import LoadingScreen from '../components/LoadingScreen';
import ErrorScreen from '../components/ErrorScreen';

export default function LoginScreen() {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const { selectedClient, isLoading, error } = useAppSelector((state) => state.auth);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const handleLogin = async () => {
    if (!selectedClient) {
      Alert.alert('Error', 'Please select a client first');
      router.replace('/client-selection');
      return;
    }

    setIsLoggingIn(true);
    dispatch(setLoading(true));
    dispatch(setError(null));

    try {
      const result = await authService.login(selectedClient);
      dispatch(loginSuccess(result));
      router.replace('/home');
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Login failed';
      dispatch(setError(errorMessage));
      Alert.alert('Login Failed', errorMessage);
    } finally {
      setIsLoggingIn(false);
      dispatch(setLoading(false));
    }
  };

  if (isLoading || isLoggingIn) {
    return <LoadingScreen message="Logging in..." />;
  }

  if (error) {
    return (
      <ErrorScreen
        message={error}
        onRetry={() => {
          dispatch(setError(null));
          handleLogin();
        }}
      />
    );
  }

  if (!selectedClient) {
    router.replace('/client-selection');
    return null;
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Login to {selectedClient.toUpperCase()}</Text>
      <Text style={styles.subtitle}>Sign in with your organization credentials</Text>
      
      <TouchableOpacity style={styles.loginButton} onPress={handleLogin}>
        <Text style={styles.loginButtonText}>Sign In with SSO</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.backButton}
        onPress={() => router.back()}
      >
        <Text style={styles.backButtonText}>Back</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: 20,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    color: '#666',
    marginBottom: 48,
    textAlign: 'center',
  },
  loginButton: {
    backgroundColor: '#007AFF',
    paddingVertical: 16,
    paddingHorizontal: 48,
    borderRadius: 8,
    width: '100%',
    maxWidth: 300,
    alignItems: 'center',
    marginBottom: 16,
  },
  loginButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
  },
  backButton: {
    paddingVertical: 12,
    paddingHorizontal: 24,
  },
  backButtonText: {
    color: '#007AFF',
    fontSize: 16,
  },
});

