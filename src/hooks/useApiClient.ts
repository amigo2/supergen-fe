import { useEffect } from 'react';
import { apiClient } from '../services/apiClient';
import { useAppSelector } from './useAppSelector';

/**
 * Hook to initialize API client with auth token from Redux store
 * Call this in your root component to set up the API client
 * In override mode, still tries to use tokens if available (some endpoints require auth)
 */
export function useApiClient() {
  const { tokens, overrideMode } = useAppSelector((state) => state.auth);

  useEffect(() => {
    apiClient.setAuthTokenGetter(() => {
      // Always try to use tokens if available, even in override mode
      // Some endpoints (like /api/v2/trays) require authentication
      // Override mode bypasses login UI but still needs tokens for protected endpoints
      return tokens?.accessToken || null;
    });
  }, [tokens, overrideMode]);
}

