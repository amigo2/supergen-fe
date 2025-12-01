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
          const errorMsg = Array.isArray(params.error_description) 
            ? params.error_description[0] 
            : params.error_description;
          const errorCode = Array.isArray(params.error) 
            ? params.error[0] 
            : params.error;
          const fullError = errorMsg || errorCode || 'Authentication failed';
          
          // Log full error details including URL
          const currentUrl = typeof window !== 'undefined' ? window.location.href : '';
          console.error('🔴 [Auth] Cognito error:', { 
            error: errorCode, 
            description: errorMsg, 
            allParams: params,
            currentUrl: currentUrl,
            errorUrl: currentUrl.includes('error') ? currentUrl : 'N/A'
          });
          
          // Extract error from URL if available
          if (typeof window !== 'undefined') {
            const urlParams = new URLSearchParams(window.location.search);
            const urlError = urlParams.get('error');
            const urlErrorDesc = urlParams.get('error_description');
            if (urlError || urlErrorDesc) {
              console.error('🔴 [Auth] Error from URL params:', {
                error: urlError,
                error_description: urlErrorDesc
              });
            }
          }
          
          // Handle specific errors
          if (errorCode === 'invalid_scope') {
            dispatch(setError(`Invalid scope requested. Please check OAuth scopes configuration. Details: ${errorMsg || errorCode}`));
          } else if (errorCode === 'invalid_request') {
            dispatch(setError(`Invalid request parameters. Check redirect URI and client configuration. Details: ${errorMsg || errorCode}`));
          } else {
            dispatch(setError(fullError));
          }
          
          // Redirect back to login immediately (don't wait)
          router.replace('/login');
          return;
        }

        // Check if we have an authorization code
        const code = Array.isArray(params.code) ? params.code[0] : params.code;
        if (!code) {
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
        // Domain format: pool ID in lowercase with underscore removed
        const domainPart = config.domain 
          ? config.domain.replace(/^https?:\/\//, '').split('.')[0] // Extract domain from full URL if provided
          : config.userPoolId.toLowerCase().replace(/_/g, '');
        const hostedUiDomain = `${domainPart}.auth.${config.region}.amazoncognito.com`;
        const hostedUiBase = `https://${hostedUiDomain}`;
        
        // Build redirect URI (must match the one used in login)
        const redirectUri = Platform.OS === 'web'
          ? `${typeof window !== 'undefined' ? window.location.origin : 'http://localhost:8081'}/auth`
          : AuthSession.makeRedirectUri({
              scheme: 'scalpel',
              path: 'auth',
            });

        // Build authority (cognito-idp endpoint) for JWKS
        const userPoolId = config.userPoolId.trim().replace(/\s+/g, '');
        const region = config.region.trim();
        const authority = `https://cognito-idp.${region}.amazonaws.com/${userPoolId}`;
        
        // Manually construct discovery document (avoid CORS issues)
        const discovery: AuthSession.DiscoveryDocument = {
          authorizationEndpoint: `${hostedUiBase}/oauth2/authorize`,
          tokenEndpoint: `${hostedUiBase}/oauth2/token`,
          revocationEndpoint: `${hostedUiBase}/oauth2/revoke`,
          userInfoEndpoint: `${hostedUiBase}/oauth2/userInfo`,
          jwksUri: `${authority}/.well-known/jwks.json`,
          issuer: authority,
          endSessionEndpoint: `${hostedUiBase}/logout`,
        };
        
        // Get PKCE verifier from storage (sessionStorage for web, AsyncStorage for mobile)
        // We always use manual redirect now, so we always have PKCE
        let codeVerifier: string | null = null;
        if (Platform.OS === 'web' && typeof window !== 'undefined') {
          codeVerifier = sessionStorage.getItem('pkce_verifier');
        } else {
          // Mobile - use AsyncStorage
          const AsyncStorage = require('@react-native-async-storage/async-storage').default;
          codeVerifier = await AsyncStorage.getItem('pkce_verifier');
        }
        
        if (!codeVerifier) {
          throw new Error('PKCE verifier not found. Please try logging in again.');
        }
        
        console.log('🔵 [Auth] Using PKCE verifier for token exchange');
        // Manual token exchange with PKCE (like tray_builder does)
        const tokenEndpoint = `${hostedUiBase}/oauth2/token`;
        const body = new URLSearchParams({
          grant_type: 'authorization_code',
          client_id: config.clientId,
          code: code as string,
          redirect_uri: redirectUri,
          code_verifier: codeVerifier,
        });
        
        const response = await fetch(tokenEndpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: body.toString(),
        });
        
        if (!response.ok) {
          const errorText = await response.text();
          console.error('🔴 [Auth] Token exchange failed:', errorText);
          throw new Error(`Token exchange failed: ${response.status} ${response.statusText}`);
        }
        
        const tokenData = await response.json();
        const tokenResponse = {
          accessToken: tokenData.access_token,
          idToken: tokenData.id_token,
          refreshToken: tokenData.refresh_token,
          expiresIn: tokenData.expires_in,
        };
        
        // Clean up storage
        if (Platform.OS === 'web' && typeof window !== 'undefined') {
          sessionStorage.removeItem('pkce_verifier');
          sessionStorage.removeItem('oauth_state');
          sessionStorage.removeItem('oauth_nonce');
        } else {
          // Mobile - use AsyncStorage
          const AsyncStorage = require('@react-native-async-storage/async-storage').default;
          await AsyncStorage.removeItem('pkce_verifier');
          await AsyncStorage.removeItem('oauth_state');
          await AsyncStorage.removeItem('oauth_nonce');
        }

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

