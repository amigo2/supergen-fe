import { useEffect } from 'react';
import { apiClient } from '../services/apiClient';
import { useAppSelector } from './useAppSelector';

/**
 * Hook to initialize API client with auth token from Redux store
 * Call this in your root component to set up the API client
 * In override mode, allows requests without tokens (similar to tray_builder machine config override)
 */
export function useApiClient() {
  const { tokens, overrideMode } = useAppSelector((state) => state.auth);

  useEffect(() => {
    apiClient.setAuthTokenGetter(() => {
      // In override mode, allow requests without tokens
      if (overrideMode) {
        return null; // No token needed in override mode
      }
      return tokens?.accessToken || null;
    });
  }, [tokens, overrideMode]);
}

