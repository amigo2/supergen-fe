import { useState, useEffect } from 'react';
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
  const [hasMounted, setHasMounted] = useState(false);

  // Mark as mounted to prevent auto-triggering
  useEffect(() => {
    setHasMounted(true);
  }, []);

  // Navigate to client selection if no client is selected (use useEffect to avoid navigation during render)
  useEffect(() => {
    if (hasMounted && !selectedClient) {
      console.log('🔵 [LoginScreen] No client selected, redirecting to client selection');
      router.replace('/client-selection');
    }
  }, [selectedClient, router, hasMounted]);
  
  // Log when component mounts/updates
  useEffect(() => {
    console.log('🔵 [LoginScreen] Component mounted/updated', { 
      selectedClient, 
      isLoading, 
      isLoggingIn,
      hasMounted 
    });
  }, [selectedClient, isLoading, isLoggingIn, hasMounted]);

  const handleLogin = async () => {
    console.log('🔵 [LoginScreen] handleLogin called - user clicked login button');
    
    if (!selectedClient) {
      console.warn('⚠️ [LoginScreen] No client selected');
      Alert.alert('Error', 'Please select a client first');
      router.replace('/client-selection');
      return;
    }

    console.log('🔵 [LoginScreen] Starting SSO login for client:', selectedClient);
    setIsLoggingIn(true);
    dispatch(setLoading(true));
    dispatch(setError(null));

    try {
      const result = await authService.login(selectedClient);
      console.log('🔵 [LoginScreen] Login successful');
      dispatch(loginSuccess(result));
      router.replace('/home');
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Login failed';
      console.error('🔴 [LoginScreen] Login failed:', errorMessage);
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

  // Don't render if no client selected (navigation handled in useEffect)
  if (!selectedClient) {
    return <LoadingScreen message="Redirecting..." />;
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Login to {selectedClient.toUpperCase()}</Text>
      <Text style={styles.subtitle}>Sign in with your organization credentials</Text>
      
      <TouchableOpacity 
        style={[styles.loginButton, (isLoggingIn || isLoading) && styles.loginButtonDisabled]} 
        onPress={handleLogin}
        disabled={isLoggingIn || isLoading}
      >
        <Text style={styles.loginButtonText}>
          {isLoggingIn ? 'Opening SSO...' : 'Sign In with SSO'}
        </Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.backButton}
        onPress={() => {
          console.log('🔵 [LoginScreen] Back button clicked');
          router.back();
        }}
        disabled={isLoggingIn || isLoading}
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
  loginButtonDisabled: {
    opacity: 0.6,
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

