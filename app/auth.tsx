import { useEffect } from 'react';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useAppDispatch } from '../src/hooks/useAppDispatch';
import { useAppSelector } from '../src/hooks/useAppSelector';
import { loginSuccess, setLoading, setError } from '../src/stores/authSlice';
import { authService } from '../src/services/authService';
import LoadingScreen from '../src/components/LoadingScreen';
import { Platform } from 'react-native';
import * as AuthSession from 'expo-auth-session';

/**
 * Auth callback route - handles OAuth redirect from Cognito
 * This route receives the authorization code and exchanges it for tokens
 */
export default function AuthCallback() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const dispatch = useAppDispatch();
  const { selectedClient } = useAppSelector((state) => state.auth);

  useEffect(() => {
    const handleCallback = async () => {
      dispatch(setLoading(true));
      
      try {
        // Check if we have an error from Cognito
        if (params.error) {
          throw new Error(params.error_description || params.error || 'Authentication failed');
        }

        // Check if we have an authorization code
        if (!params.code) {
          throw new Error('No authorization code received');
        }

        // We need the client to complete the auth flow
        if (!selectedClient) {
          router.replace('/client-selection');
          return;
        }

        // Complete the token exchange
        const config = authService.getConfig();
        if (!config) {
          throw new Error('Client configuration not found');
        }

        // Build Hosted UI domain
        const hostedUiDomain = config.domain || `${config.userPoolId}.auth.${config.region}.amazoncognito.com`;
        const hostedUiBase = `https://${hostedUiDomain}`;
        const discoveryUrl = `${hostedUiBase}/.well-known/openid-configuration`;
        
        // Build redirect URI (must match the one used in login)
        const redirectUri = Platform.OS === 'web'
          ? `${typeof window !== 'undefined' ? window.location.origin : 'http://localhost:8081'}/auth`
          : AuthSession.makeRedirectUri({
              scheme: 'scalpel',
              path: 'auth',
            });

        const discovery = await AuthSession.fetchDiscoveryAsync(discoveryUrl);
        
        const tokenResponse = await AuthSession.exchangeCodeAsync(
          {
            clientId: config.clientId,
            code: params.code as string,
            redirectUri,
            extraParams: {},
          },
          discovery
        );

        const tokens = {
          accessToken: tokenResponse.accessToken,
          idToken: tokenResponse.idToken || '',
          refreshToken: tokenResponse.refreshToken || '',
          expiresAt: Date.now() + (tokenResponse.expiresIn || 3600) * 1000,
        };

        // Extract user info from ID token
        const base64Url = tokens.idToken.split('.')[1];
        const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
        const jsonPayload = decodeURIComponent(
          atob(base64)
            .split('')
            .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
            .join('')
        );
        const payload = JSON.parse(jsonPayload);
        
        const user = {
          id: payload.sub || '',
          email: payload.email || '',
          name: payload.name || payload['cognito:username'] || '',
          client: selectedClient,
          poolId: config.userPoolId,
        };

        // Store tokens
        await authService.storeTokens(tokens, selectedClient, user);
        
        // Update Redux store
        dispatch(loginSuccess({ user, tokens }));
        
        // Redirect to home
        router.replace('/home');
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Authentication failed';
        dispatch(setError(errorMessage));
      } finally {
        dispatch(setLoading(false));
      }
    };

    handleCallback();
  }, [params, router, dispatch, selectedClient]);

  // Show loading while processing
  return <LoadingScreen message="Completing authentication..." />;
}

