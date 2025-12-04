import { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useAppDispatch } from '../hooks/useAppDispatch';
import { useAppSelector } from '../hooks/useAppSelector';
import { loginSuccess, setLoading, setError } from '../stores/authSlice';
import { authService } from '../services/authService';
import { useRouter } from 'expo-router';
import LoadingScreen from '../components/LoadingScreen';
import ErrorScreen from '../components/ErrorScreen';
import ScalpelLogo from '../components/ScalpelLogo';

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
    <LinearGradient
      colors={['#9333EA', '#EC4899']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.container}
    >
      <View style={styles.content}>
        <ScalpelLogo size={160} />
        <View style={styles.welcomeContainer}>
          <Text style={styles.welcomeText}>Welcome</Text>
          <Text style={styles.welcomeText}>to</Text>
          <Text style={styles.welcomeText}>Scalpel AI</Text>
        </View>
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
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  welcomeContainer: {
    alignItems: 'center',
    marginTop: 16,
    marginBottom: 8,
  },
  welcomeText: {
    fontSize: 32,
    fontWeight: '700',
    color: '#fff',
    textAlign: 'center',
    letterSpacing: 0.5,
    lineHeight: 40,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    marginTop: 8,
    marginBottom: 12,
    color: '#fff',
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 18,
    color: '#fff',
    marginBottom: 48,
    textAlign: 'center',
    opacity: 0.9,
  },
  loginButton: {
    backgroundColor: '#9333EA',
    paddingVertical: 18,
    paddingHorizontal: 48,
    borderRadius: 12,
    width: '100%',
    maxWidth: 320,
    alignItems: 'center',
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  loginButtonDisabled: {
    opacity: 0.6,
  },
  loginButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  backButton: {
    paddingVertical: 12,
    paddingHorizontal: 24,
  },
  backButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    opacity: 0.9,
  },
});

