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
  const { isAuthenticated, isLoading } = useAppSelector((state) => state.auth);

  useEffect(() => {
    const checkAuth = async () => {
      dispatch(setLoading(true));
      try {
        const stored = await authService.getStoredTokens();
        if (stored) {
          dispatch(loginSuccess({ user: stored.user, tokens: stored.tokens }));
          router.replace('/home');
        } else {
          router.replace('/client-selection');
        }
      } catch (error) {
        dispatch(setError(error instanceof Error ? error.message : 'Failed to check authentication'));
        router.replace('/client-selection');
      } finally {
        dispatch(setLoading(false));
      }
    };

    if (!isAuthenticated) {
      checkAuth();
    } else {
      router.replace('/home');
    }
  }, [isAuthenticated, router, dispatch]);

  if (isLoading) {
    return <LoadingScreen message="Checking authentication..." />;
  }

  return null;
}

