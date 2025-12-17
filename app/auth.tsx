import { useEffect, useState, useRef } from 'react';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useAppDispatch } from '../src/hooks/useAppDispatch';
import { useAppSelector } from '../src/hooks/useAppSelector';
import { loginSuccess, setLoading, setError, setClient } from '../src/stores/authSlice';
import { authService } from '../src/services/authService';
import LoadingScreen from '../src/components/LoadingScreen';
import { Platform } from 'react-native';
import * as AuthSession from 'expo-auth-session';
import { Client } from '../src/types/auth';

/**
 * Auth callback route - handles OAuth redirect from Cognito
 * This route receives the authorization code and exchanges it for tokens
 */
export default function AuthCallback() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const dispatch = useAppDispatch();
  const { selectedClient } = useAppSelector((state) => state.auth);
  const [isMounted, setIsMounted] = useState(false);
  const hasProcessedRef = useRef(false);

  // Wait for component to mount before attempting navigation
  useEffect(() => {
    // Small delay to ensure router is ready
    const timer = setTimeout(() => {
      console.log('✅ [Auth] Router ready');
      setIsMounted(true);
    }, 200);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    // Don't run callback until component is mounted and haven't processed yet
    if (!isMounted) {
      return;
    }
    
    if (hasProcessedRef.current) {
      console.log('⚠️ [Auth] Callback already processed, skipping...');
      return;
    }

    const handleCallback = async () => {
      hasProcessedRef.current = true; // Prevent multiple executions
      console.log('🚀 [Auth] Starting authentication callback...');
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

        // CRITICAL: Get client from Redux OR sessionStorage (in case Redux state was lost)
        let clientToUse = selectedClient;
        if (!clientToUse && Platform.OS === 'web' && typeof window !== 'undefined') {
          const storedClient = sessionStorage.getItem('oauth_client') as Client | null;
          if (storedClient && (storedClient === 'mayo' || storedClient === 'gmlx')) {
            console.log(`🔵 [Auth] Retrieved client from sessionStorage: ${storedClient}`);
            clientToUse = storedClient;
            // Update Redux state
            dispatch(setClient(storedClient));
          }
        }
        
        console.log(`🔵 [Auth] Using client: ${clientToUse || 'none'}`);
        
        // We need the client to complete the auth flow
        if (!clientToUse) {
          console.log('🔴 [Auth] No client found in Redux or sessionStorage, redirecting to client-selection');
          router.replace('/client-selection');
          return;
        }

        // Set the client in authService (needed for config)
        authService.setClient(clientToUse);
        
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
        
        // CRITICAL DEBUG: Log domain construction in callback
        console.log('🔵 [Auth Callback] Domain construction DEBUG:', {
          rawUserPoolId: config.userPoolId,
          domainPart,
          region: config.region,
          hostedUiDomain,
          hostedUiBase,
          expectedUrl: 'https://eu-west-2meyjjtzmq.auth.eu-west-2.amazoncognito.com',
          matches: hostedUiBase === 'https://eu-west-2meyjjtzmq.auth.eu-west-2.amazoncognito.com',
        });
        
        // Build redirect URI (must match the one used in login)
        let redirectUri: string;
        if (Platform.OS === 'web') {
          redirectUri = `${typeof window !== 'undefined' ? window.location.origin : 'http://localhost:8081'}/auth`;
        } else {
          // On mobile, use custom scheme (must match what's registered in Cognito)
          redirectUri = AuthSession.makeRedirectUri({
            scheme: 'scalpel',
            path: 'auth',
            useProxy: false, // Don't use Expo proxy, use direct custom scheme
          });
          
          // If makeRedirectUri returns exp:// URL in development, override it with custom scheme
          if (redirectUri.startsWith('exp://')) {
            redirectUri = 'scalpel://auth';
            console.log('🔵 [Auth] Overriding Expo dev URL with custom scheme:', redirectUri);
          }
        }
        
        // Normalize: remove trailing slash
        redirectUri = redirectUri.replace(/\/+$/, '');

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
          client: clientToUse,
          poolId: config.userPoolId,
        };

        // Store tokens first (CRITICAL: Do this before Redux update)
        console.log(`🔵 [Auth] Storing tokens... (client: ${clientToUse}, email: ${user.email})`);
        await authService.storeTokens(tokens, clientToUse, user);
        
        // Verify tokens were stored
        const verifyStored = await authService.getStoredTokens();
        if (!verifyStored || !verifyStored.tokens || !verifyStored.tokens.accessToken) {
          console.log('🔴 [Auth] Tokens not found after storage, retrying...');
          await authService.storeTokens(tokens, clientToUse, user);
          await new Promise(resolve => setTimeout(resolve, 100));
          const verifyStored2 = await authService.getStoredTokens();
          if (!verifyStored2 || !verifyStored2.tokens || !verifyStored2.tokens.accessToken) {
            throw new Error('Failed to store tokens after retry');
          }
          console.log('✅ [Auth] Tokens stored successfully after retry');
        } else {
          console.log('✅ [Auth] Tokens stored and verified successfully');
        }
        
        // Update Redux store AFTER tokens are confirmed stored
        dispatch(setClient(clientToUse)); // Ensure client is set in Redux
        dispatch(loginSuccess({ user, tokens }));
        
        // Wait for Redux state to propagate
        await new Promise(resolve => setTimeout(resolve, 200));
        
        // Clean up sessionStorage
        if (Platform.OS === 'web' && typeof window !== 'undefined') {
          sessionStorage.removeItem('oauth_client');
        }
        
        console.log('✅ [Auth] Login successful, redirecting to tray-selection');
        
        // Small delay to ensure everything is ready before redirect
        await new Promise(resolve => setTimeout(resolve, 300));
        
        // Redirect directly to tray selection (Spot Check workflow)
        setTimeout(() => {
          try {
            router.replace('/spot-check/tray-selection');
          } catch (navError) {
            console.error('🔴 [Auth] Navigation error:', navError);
            // Fallback: try using window.location for web
            if (Platform.OS === 'web' && typeof window !== 'undefined') {
              window.location.href = '/spot-check/tray-selection';
            }
          }
        }, 100);
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Authentication failed';
        console.error('🔴 [Auth] Error:', errorMessage);
        dispatch(setError(errorMessage));
      } finally {
        dispatch(setLoading(false));
      }
    };

    handleCallback();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isMounted]); // Only depend on isMounted, params are checked inside

  // Show loading while processing
  return <LoadingScreen message="Completing authentication..." />;
}

