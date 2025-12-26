import { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert, ScrollView, SafeAreaView } from 'react-native';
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
      router.replace('/(tabs)/trays');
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
    <SafeAreaView style={styles.container}>
      <ScrollView 
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.content}>
          {/* Logo */}
          <ScalpelLogo size={36} />

          {/* Title Section */}
          <View style={styles.titleSection}>
            <Text style={styles.title}>Sign in</Text>
            <Text style={styles.subtitle}>Sign in with your corporate ID</Text>
            
            {/* Testing Notice */}
            <View style={styles.testingNotice}>
              <Text style={styles.testingNoticeText}>
                This is for testing purposes. Please click "Enter ID" without adding any data.
              </Text>
            </View>
            
            {/* Enter ID Button (SSO) - This is the main login button */}
            <TouchableOpacity 
              style={[styles.enterIdButton, (isLoggingIn || isLoading) && styles.buttonDisabled]} 
              onPress={handleLogin}
              disabled={isLoggingIn || isLoading}
            >
              <Text style={styles.enterIdButtonText}>
                {isLoggingIn ? 'Opening SSO...' : 'Enter ID'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  content: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 64,
    paddingBottom: 32,
    justifyContent: 'center',
  },
  titleSection: {
    marginTop: 24,
    gap: 24,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    lineHeight: 32,
    color: '#09090b',
    fontFamily: 'Inter',
  },
  subtitle: {
    fontSize: 14,
    fontWeight: '400',
    lineHeight: 20,
    color: '#71717a',
    fontFamily: 'Inter',
  },
  testingNotice: {
    backgroundColor: '#fef3c7',
    borderWidth: 1,
    borderColor: '#fbbf24',
    borderRadius: 8,
    padding: 12,
    marginTop: 8,
  },
  testingNoticeText: {
    fontSize: 13,
    fontWeight: '400',
    lineHeight: 18,
    color: '#92400e',
    fontFamily: 'Inter',
    textAlign: 'center',
  },
  enterIdButton: {
    backgroundColor: '#14b8a6',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 9999,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  enterIdButtonText: {
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 20,
    color: '#fafafa',
    fontFamily: 'Inter',
  },
  buttonDisabled: {
    opacity: 0.6,
  },
});

