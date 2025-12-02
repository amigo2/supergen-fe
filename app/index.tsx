import { useEffect } from 'react';
import { useRouter } from 'expo-router';
import { useAppSelector } from '../src/hooks/useAppSelector';
import LoadingScreen from '../src/components/LoadingScreen';
import { authService } from '../src/services/authService';
import { useAppDispatch } from '../src/hooks/useAppDispatch';
import { loginSuccess, setLoading, setError } from '../src/stores/authSlice';

export default function Index() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { isAuthenticated, isLoading, user, selectedClient } = useAppSelector((state) => state.auth);

  useEffect(() => {
    const checkAuth = async () => {
      // Don't check if we're already authenticated and have a user
      if (isAuthenticated && user && selectedClient) {
        console.log('🔵 [Index] Already authenticated, redirecting to tray-selection');
        router.replace('/spot-check/tray-selection');
        return;
      }

      dispatch(setLoading(true));
      try {
        const stored = await authService.getStoredTokens();
        if (stored && stored.user && stored.client) {
          console.log('🔵 [Index] Found stored tokens, restoring session');
          dispatch(loginSuccess({ user: stored.user, tokens: stored.tokens }));
          // Redirect directly to tray selection (Spot Check workflow)
          router.replace('/spot-check/tray-selection');
        } else {
          console.log('🔵 [Index] No stored tokens, redirecting to client-selection');
          router.replace('/client-selection');
        }
      } catch (error) {
        console.error('🔴 [Index] Error checking auth:', error);
        dispatch(setError(error instanceof Error ? error.message : 'Failed to check authentication'));
        router.replace('/client-selection');
      } finally {
        dispatch(setLoading(false));
      }
    };

    // Only check auth if not already authenticated
    if (!isAuthenticated || !user || !selectedClient) {
      checkAuth();
    } else {
      // Already authenticated, redirect to tray selection
      router.replace('/spot-check/tray-selection');
    }
  }, [isAuthenticated, user, selectedClient, router, dispatch]);

  if (isLoading) {
    return <LoadingScreen message="Checking authentication..." />;
  }

  return null;
}

