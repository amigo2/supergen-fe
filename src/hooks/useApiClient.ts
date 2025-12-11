import { useEffect } from 'react';
import { apiClient, mlApiClient } from '../services/apiClient';
import { useAppSelector } from './useAppSelector';

/**
 * Hook to initialize API client with auth token from Redux store
 * Call this in your root component to set up the API client
 * In override mode, still tries to use tokens if available (some endpoints require auth)
 */
export function useApiClient() {
  const { tokens, overrideMode } = useAppSelector((state) => state.auth);

  useEffect(() => {
    console.log('🔵 [useApiClient] Setting auth token getter', {
      hasTokens: !!tokens,
      hasAccessToken: !!tokens?.accessToken,
      overrideMode,
    });
    
    const tokenGetter = () => {
      const token = tokens?.accessToken || null;
      console.log('🔵 [useApiClient] Token getter called', {
        hasToken: !!token,
        tokenLength: token?.length || 0,
      });
      // Always try to use tokens if available, even in override mode
      // Some endpoints (like /api/v2/trays) require authentication
      // Override mode bypasses login UI but still needs tokens for protected endpoints
      return token;
    };
    
    // Set auth token getter for both API clients
    apiClient.setAuthTokenGetter(tokenGetter);
    mlApiClient.setAuthTokenGetter(tokenGetter);
  }, [tokens, overrideMode]);
}

