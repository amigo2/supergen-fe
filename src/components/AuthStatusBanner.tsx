import { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { useAppSelector } from '../hooks/useAppSelector';
import { apiClient } from '../services/apiClient';
import { APP_CONFIG } from '../utils/config';

interface AuthStatus {
  status: 'checking' | 'success' | 'error' | 'no-token';
  message: string;
  details?: string;
}

/**
 * AuthStatusBanner Component
 * Shows authentication status and allows testing Cognito token validation
 */
export default function AuthStatusBanner() {
  const { tokens, selectedClient } = useAppSelector((state) => state.auth);
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(null);
  const [isTesting, setIsTesting] = useState(false);

  // Check auth status on mount and when tokens change
  useEffect(() => {
    checkAuthStatus();
  }, [tokens, selectedClient]);

  const checkAuthStatus = async () => {
    if (!tokens?.accessToken) {
      setAuthStatus({
        status: 'no-token',
        message: 'No authentication token',
        details: 'Please log in',
      });
      return;
    }

    setAuthStatus({
      status: 'checking',
      message: 'Checking authentication...',
    });

    try {
      // Test the /api/v2/auth/validate endpoint
      const response = await apiClient.post<{
        user_id: string;
        email?: string;
        client?: string;
        pool_id?: string;
      }>('/api/v2/auth/validate');

      setAuthStatus({
        status: 'success',
        message: `✅ Cognito authentication verified`,
        details: `User: ${response.email || response.user_id} | Client: ${response.client || selectedClient || 'unknown'}`,
      });
    } catch (error: any) {
      const errorMessage = error?.message || 'Unknown error';
      const statusCode = error?.status;

      if (statusCode === 401) {
        setAuthStatus({
          status: 'error',
          message: '❌ Authentication failed - Token invalid or expired',
          details: 'Please log in again',
        });
      } else if (statusCode === 0 || errorMessage.includes('network') || errorMessage.includes('fetch')) {
        setAuthStatus({
          status: 'error',
          message: '⚠️ Cannot reach backend API',
          details: `Check if backend is running at ${APP_CONFIG.apiBaseUrl}`,
        });
      } else {
        setAuthStatus({
          status: 'error',
          message: `❌ Authentication error: ${errorMessage}`,
          details: statusCode ? `HTTP ${statusCode}` : undefined,
        });
      }
    }
  };

  const handleTestAuth = async () => {
    setIsTesting(true);
    await checkAuthStatus();
    setIsTesting(false);
  };

  if (!authStatus) {
    return null;
  }

  const getStatusColor = () => {
    switch (authStatus.status) {
      case 'success':
        return '#4caf50';
      case 'error':
        return '#f44336';
      case 'checking':
        return '#ff9800';
      default:
        return '#757575';
    }
  };

  return (
    <View style={[styles.container, { borderLeftColor: getStatusColor() }]}>
      <View style={styles.content}>
        <Text style={styles.message}>{authStatus.message}</Text>
        {authStatus.details && (
          <Text style={styles.details}>{authStatus.details}</Text>
        )}
      </View>
      <TouchableOpacity
        style={styles.testButton}
        onPress={handleTestAuth}
        disabled={isTesting}
      >
        {isTesting ? (
          <ActivityIndicator size="small" color="#14b8a6" />
        ) : (
          <Text style={styles.testButtonText}>Test</Text>
        )}
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f5f5f5',
    padding: 12,
    borderRadius: 8,
    marginBottom: 16,
    borderLeftWidth: 4,
  },
  content: {
    flex: 1,
  },
  message: {
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 20,
    color: '#18181b',
    marginBottom: 4,
    fontFamily: 'Inter',
  },
  details: {
    fontSize: 12,
    fontWeight: '400',
    lineHeight: 16,
    color: '#71717a',
    fontFamily: 'Inter',
  },
  testButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: '#fff',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#14b8a6',
    marginLeft: 8,
  },
  testButtonText: {
    color: '#14b8a6',
    fontSize: 12,
    fontWeight: '600',
    fontFamily: 'Inter',
  },
});

