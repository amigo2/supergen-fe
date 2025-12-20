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
    // REMOVED: Excessive logging - only log when tokens actually change
    // console.log('🔵 [useApiClient] Setting auth token getter', {
    //   hasTokens: !!tokens,
    //   hasAccessToken: !!tokens?.accessToken,
    //   overrideMode,
    // });
    
    const tokenGetter = () => {
      // First try Redux store
      let token = tokens?.accessToken || null;
      
      // Fallback: Check localStorage if Redux doesn't have token
      // This handles cases where tokens are in localStorage but not yet loaded into Redux
      if (!token && typeof window !== 'undefined' && window.localStorage) {
        try {
          token = window.localStorage.getItem('auth_access_token');
        } catch (e) {
          // localStorage access failed, ignore
        }
      }
      
      // REMOVED: Excessive logging - token getter is called on every API request
      // console.log('🔵 [useApiClient] Token getter called', {
      //   hasToken: !!token,
      //   tokenLength: token?.length || 0,
      //   source: tokens?.accessToken ? 'redux' : (token ? 'localStorage' : 'none'),
      // });
      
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

