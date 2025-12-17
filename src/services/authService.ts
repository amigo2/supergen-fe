import { Platform, Linking } from 'react-native';
import * as AuthSession from 'expo-auth-session';
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CognitoConfig, AuthTokens, User, Client } from '../types/auth';
import { APP_CONFIG } from '../utils/config';
import { generateRandomString, generateCodeChallenge } from '../utils/cryptoUtils';

// Client to Cognito configuration mapping
const COGNITO_CONFIGS: Record<Client, CognitoConfig> = {
  mayo: {
    client: 'mayo',
    userPoolId: APP_CONFIG.cognito.mayo.userPoolId,
    clientId: APP_CONFIG.cognito.mayo.clientId,
    region: APP_CONFIG.cognito.mayo.region,
    domain: APP_CONFIG.cognito.mayo.domain,
  },
  gmlx: {
    client: 'gmlx',
    userPoolId: APP_CONFIG.cognito.gmlx.userPoolId,
    clientId: APP_CONFIG.cognito.gmlx.clientId,
    region: APP_CONFIG.cognito.gmlx.region,
    domain: APP_CONFIG.cognito.gmlx.domain,
  },
};

const TOKEN_STORAGE_KEYS = {
  accessToken: 'auth_access_token',
  idToken: 'auth_id_token',
  refreshToken: 'auth_refresh_token',
  expiresAt: 'auth_expires_at',
  client: 'auth_client',
  user: 'auth_user',
};

export class AuthService {
  private config: CognitoConfig | null = null;

  setClient(client: Client) {
    this.config = COGNITO_CONFIGS[client];
  }

  getConfig(): CognitoConfig | null {
    return this.config;
  }

  async login(client: Client): Promise<{ tokens: AuthTokens; user: User }> {
    this.setClient(client);
    if (!this.config) {
      throw new Error('Client configuration not found');
    }

    // Validate configuration - check for empty strings too
    if (!this.config.userPoolId || !this.config.userPoolId.trim()) {
      throw new Error(`Missing ${client} User Pool ID. Please set EXPO_PUBLIC_${client.toUpperCase()}_USER_POOL_ID environment variable.`);
    }
    if (!this.config.clientId || !this.config.clientId.trim()) {
      throw new Error(`Missing ${client} Client ID. Please set EXPO_PUBLIC_${client.toUpperCase()}_CLIENT_ID environment variable.`);
    }
    if (!this.config.region || !this.config.region.trim()) {
      throw new Error(`Missing ${client} Region. Please set EXPO_PUBLIC_${client.toUpperCase()}_REGION environment variable.`);
    }
    
    // CRITICAL: Validate client_id is not null/undefined/empty before proceeding
    const clientId = this.config.clientId.trim();
    if (!clientId || clientId === 'null' || clientId === 'undefined' || clientId.length === 0) {
      console.error('🔴 [Auth] CRITICAL ERROR: Client ID is invalid!', {
        client,
        clientId: this.config.clientId,
        clientIdType: typeof this.config.clientId,
        config: this.config,
        appConfig: APP_CONFIG.cognito[client],
      });
      throw new Error(`Invalid Client ID for ${client}. Check EXPO_PUBLIC_${client.toUpperCase()}_CLIENT_ID environment variable.`);
    }
    
    // Log config for debugging
    console.log('🔵 [Auth] Login config validation:', {
      client,
      hasUserPoolId: !!this.config.userPoolId,
      userPoolIdLength: this.config.userPoolId.length,
      hasClientId: !!this.config.clientId,
      clientIdLength: this.config.clientId.length,
      clientIdValue: this.config.clientId.substring(0, 10) + '...',
      clientIdFull: this.config.clientId, // Log full client ID for debugging
      hasRegion: !!this.config.region,
      regionValue: this.config.region,
      configSource: APP_CONFIG.cognito[client],
    });

    // Build Hosted UI domain (Cognito uses Hosted UI for OAuth)
    // Format: {domain}.auth.{region}.amazoncognito.com
    // Pool ID format: region_poolId (e.g., eu-west-2_meYJjtzmQ)
    // Domain format: pool ID converted to lowercase, underscore removed (e.g., eu-west-2meyjjtzmq)
    let hostedUiBase: string;
    if (this.config.domain) {
      // If domain is provided, use it (could be full URL or just prefix)
      const domain = this.config.domain.trim();
      if (domain.includes('amazoncognito.com')) {
        // Full domain provided
        hostedUiBase = domain.startsWith('http') ? domain : `https://${domain}`;
      } else {
        // Just the prefix provided (like tray_builder)
        hostedUiBase = `https://${domain}.auth.${this.config.region}.amazoncognito.com`;
      }
    } else {
      // Construct domain from pool ID (like tray_builder does)
      // Pool ID is like "eu-west-2_meYJjtzmQ"
      // Domain should be pool ID in lowercase with underscore removed: "eu-west-2meyjjtzmq"
      // Then full URL: "eu-west-2meyjjtzmq.auth.eu-west-2.amazoncognito.com"
      const userPoolId = (this.config.userPoolId || '').trim();
      const domainPart = userPoolId.toLowerCase().replace(/_/g, '');
      hostedUiBase = `https://${domainPart}.auth.${this.config.region}.amazoncognito.com`;
      
      // CRITICAL DEBUG: Log domain construction to catch the bug
      console.log('🔵 [Auth] Domain construction DEBUG:', {
        rawUserPoolId: this.config.userPoolId,
        cleanedUserPoolId: userPoolId,
        domainPart,
        region: this.config.region,
        constructedUrl: hostedUiBase,
        expectedUrl: 'https://eu-west-2meyjjtzmq.auth.eu-west-2.amazoncognito.com',
        matches: hostedUiBase === 'https://eu-west-2meyjjtzmq.auth.eu-west-2.amazoncognito.com',
      });
    }
    
    // Extract just the domain part for logging
    const hostedUiDomain = hostedUiBase.replace(/^https?:\/\//, '').split('/')[0];
    
    // Build redirect URI
    // IMPORTANT: Must match EXACTLY what's registered in Cognito (no trailing slashes, exact format)
    // Normalize like tray_builder does (remove trailing slashes)
    let redirectUri: string;
    if (Platform.OS === 'web') {
      // On web, use the exact format registered in Cognito: http://localhost:8081/auth
      const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:8081';
      redirectUri = `${origin}/auth`;
    } else {
      // On mobile, use custom scheme (must match what's registered in Cognito)
      // Force use of custom scheme even in development to match Cognito configuration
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
    
    // Normalize: remove trailing slash (like tray_builder does)
    redirectUri = redirectUri.replace(/\/+$/, '');
    
    console.log('🔵 [Auth] Redirect URI (normalized, no trailing slash):', redirectUri);
    
    // Build authority (cognito-idp endpoint) for JWKS
    // Values are already cleaned at config level, but aggressively clean again here
    // Remove ALL whitespace and any non-word characters except hyphens and underscores
    let userPoolId = (this.config.userPoolId || '').trim();
    let region = (this.config.region || '').trim();
    
    // Aggressively remove ALL whitespace (spaces, tabs, newlines, etc.)
    userPoolId = userPoolId.replace(/\s+/g, '');
    region = region.replace(/\s+/g, '');
    
    // Log the raw values before cleaning for debugging
    console.log('🔵 [Auth] Raw config values:', {
      rawUserPoolId: this.config.userPoolId,
      rawRegion: this.config.region,
      cleanedUserPoolId: userPoolId,
      cleanedRegion: region,
    });
    
    // Build authority URL
    const authority = `https://cognito-idp.${region}.amazonaws.com/${userPoolId}`;
    
    // Validate the authority URL doesn't have spaces (safety check)
    if (authority.includes(' ') || authority.includes('\t') || authority.includes('\n')) {
      console.error('🔴 [Auth] Authority URL contains whitespace!', { 
        authority, 
        userPoolId, 
        region,
        configUserPoolId: this.config.userPoolId,
        configRegion: this.config.region,
        authorityLength: authority.length,
        authorityChars: Array.from(authority).map(c => `${c}(${c.charCodeAt(0)})`).join(' ')
      });
      throw new Error('Invalid User Pool ID or Region: contains whitespace');
    }
    
    // Manually construct discovery document (Cognito Hosted UI doesn't support CORS for discovery)
    // This matches the approach used in tray_builder
    const discovery: AuthSession.DiscoveryDocument = {
      authorizationEndpoint: `${hostedUiBase}/oauth2/authorize`,
      tokenEndpoint: `${hostedUiBase}/oauth2/token`,
      revocationEndpoint: `${hostedUiBase}/oauth2/revoke`,
      userInfoEndpoint: `${hostedUiBase}/oauth2/userInfo`,
      jwksUri: `${authority}/.well-known/jwks.json`,
      issuer: authority,
      endSessionEndpoint: `${hostedUiBase}/logout`,
    };
    
    console.log('🔵 [Auth] Redirect URI:', redirectUri);
    console.log('🔵 [Auth] Hosted UI Base:', hostedUiBase);
    console.log('🔵 [Auth] Hosted UI Domain:', hostedUiDomain);
    console.log('🔵 [Auth] Authority:', authority);
    console.log('🔵 [Auth] User Pool ID (cleaned):', userPoolId);
    console.log('🔵 [Auth] Config:', {
      clientId: this.config.clientId.substring(0, 10) + '...',
      userPoolId: userPoolId, // Use cleaned version
      region: this.config.region.trim(),
      domain: this.config.domain || '(constructed)',
    });

    const request = new AuthSession.AuthRequest({
      clientId: this.config.clientId,
      // Scopes must match EXACTLY what's configured in Cognito User Pool (order matters)
      // Mayo: ['email', 'openid', 'phone'] (as configured in Cognito App Client)
      // GMLX: ['email', 'openid', 'profile'] (as configured in Cognito)
      scopes: client === 'mayo' ? ['email', 'openid', 'phone'] : ['email', 'openid', 'profile'],
      redirectUri,
      responseType: AuthSession.ResponseType.Code,
      usePKCE: true,
    });
    
    console.log('🔵 [Auth] Request scopes:', client === 'mayo' ? ['email', 'openid', 'phone'] : ['email', 'openid', 'profile']);
    console.log('🔵 [Auth] Platform:', Platform.OS);
    
    // On web, redirect directly to Cognito (like tray_builder does in browser mode)
    // The callback will be handled by /app/auth.tsx route
    if (Platform.OS === 'web') {
      console.log('🔵 [Auth] Web platform - redirecting directly to Cognito Hosted UI');
      
      // Generate PKCE challenge using cross-platform crypto utils
      const codeVerifier = generateRandomString(128);
      const codeChallenge = await generateCodeChallenge(codeVerifier);

      // Generate state and nonce (like tray_builder does)
      const state = generateRandomString(32);
      const nonce = generateRandomString(32);
      
      // Store code verifier, state, and nonce in sessionStorage for token exchange
      // CRITICAL: Also store the client so we can retrieve it in the callback
      if (typeof window !== 'undefined') {
        sessionStorage.setItem('pkce_verifier', codeVerifier);
        sessionStorage.setItem('oauth_state', state);
        sessionStorage.setItem('oauth_nonce', nonce);
        sessionStorage.setItem('oauth_redirect_uri', redirectUri); // Store for comparison
        sessionStorage.setItem('oauth_client', client); // Store client for callback
        console.log('🔵 [Auth] Stored client in sessionStorage:', client);
      }
      
      // clientId is already validated at the top of the function (line 64)
      // Build the authorization URL with PKCE (exactly like tray_builder does)
      // Use URLSearchParams to ensure proper encoding (like tray_builder)
      // IMPORTANT: Parameter order and exact format matters for Cognito
      const params = new URLSearchParams();
      params.set('response_type', 'code');
      params.set('client_id', clientId); // Use validated clientId from top of function
      params.set('redirect_uri', redirectUri); // URLSearchParams will encode this properly
      params.set('scope', client === 'mayo' ? 'email openid phone' : 'email openid profile');
      params.set('code_challenge_method', 'S256');
      params.set('code_challenge', codeChallenge);
      params.set('state', state);
      params.set('nonce', nonce);
      
      // Verify client_id is in the params
      const clientIdInParams = params.get('client_id');
      if (!clientIdInParams || clientIdInParams === 'null' || clientIdInParams === 'undefined') {
        console.error('🔴 [Auth] Client ID is null/undefined in URL params!', {
          originalClientId: this.config.clientId,
          clientIdInParams,
          config: this.config,
        });
        throw new Error('Client ID is null or undefined. Check environment variables.');
      }
      
      const authUrl = `${hostedUiBase}/oauth2/authorize?${params.toString()}`;
      
      // Validate the URL before redirecting
      try {
        const testUrl = new URL(authUrl);
        const urlClientId = testUrl.searchParams.get('client_id');
        
        // Critical check: ensure client_id is in the URL
        if (!urlClientId || urlClientId === 'null' || urlClientId === 'undefined' || urlClientId.trim() === '') {
          console.error('🔴 [Auth] CRITICAL: client_id is missing/null in authorization URL!', {
            urlClientId,
            originalClientId: this.config.clientId,
            allParams: Object.fromEntries(testUrl.searchParams.entries()),
            authUrl: authUrl.substring(0, 200) + '...',
          });
          throw new Error('Client ID is missing from authorization URL. This will cause Cognito errors.');
        }
        
        console.log('🔵 [Auth] URL validation passed:', {
          hostname: testUrl.hostname,
          pathname: testUrl.pathname,
          client_id_in_url: urlClientId.substring(0, 10) + '...',
          redirect_uri_in_url: testUrl.searchParams.get('redirect_uri'),
          scope_in_url: testUrl.searchParams.get('scope'),
          has_code_challenge: !!testUrl.searchParams.get('code_challenge'),
        });
      } catch (urlError) {
        console.error('🔴 [Auth] Invalid authorization URL:', urlError);
        throw new Error(`Invalid authorization URL: ${urlError}`);
      }
      
      console.log('🔵 [Auth] Authorization URL parameters:', {
        response_type: 'code',
        client_id: this.config.clientId,
        client_id_length: this.config.clientId.length,
        redirect_uri: redirectUri,
        redirect_uri_encoded: encodeURIComponent(redirectUri),
        redirect_uri_length: redirectUri.length,
        scope: client === 'mayo' ? 'email openid phone' : 'email openid profile',
        code_challenge_method: 'S256',
        code_challenge: codeChallenge.substring(0, 20) + '...',
        code_challenge_length: codeChallenge.length,
        state: state.substring(0, 10) + '...',
        nonce: nonce.substring(0, 10) + '...',
      });
      console.log('🔵 [Auth] Full authorization URL:', authUrl);
      console.log('🔵 [Auth] URL length:', authUrl.length);
      console.log('🔵 [Auth] Hosted UI Base:', hostedUiBase);
      console.log('🔵 [Auth] PKCE challenge generated, redirecting...');
      
      // Redirect the current window (like tray_builder's window.location.href)
      if (typeof window !== 'undefined') {
        window.location.href = authUrl;
      } else {
        throw new Error('Window object not available');
      }
      
      // This will never resolve because we're redirecting
      // The actual token exchange happens in /app/auth.tsx callback route
      // Return a promise that never resolves (the redirect happens)
      return new Promise(() => {});
    }
    
    // For mobile (iOS/Android), use expo-auth-session's promptAsync with manual discovery document
    // This handles deep linking properly and is more reliable than manual Linking.openURL
    console.log('🔵 [Auth] Mobile platform - using expo-auth-session promptAsync');
    
    // Use the AuthRequest we already created (with PKCE enabled)
    // Set the discovery document manually to avoid CORS issues
    request.discovery = discovery;
    
    console.log('🔵 [Auth] Starting auth session with promptAsync...');
    console.log('🔵 [Auth] Redirect URI:', redirectUri);
    console.log('🔵 [Auth] Discovery endpoints:', {
      authorizationEndpoint: discovery.authorizationEndpoint,
      tokenEndpoint: discovery.tokenEndpoint,
    });
    
    try {
      // Use promptAsync which handles the OAuth flow properly on mobile
      // It will open the browser/Safari, handle the redirect, and return the result
      const promptResult = await request.promptAsync(discovery, {
        useProxy: false, // Don't use Expo proxy, use direct redirect
      });
      
      if (promptResult.type === 'success') {
        console.log('✅ [Auth] promptAsync succeeded, exchanging code for tokens...');
        
        // promptAsync returns a code, we need to exchange it for tokens
        // The code verifier is stored in the request object when PKCE is enabled
        if (!promptResult.params.code) {
          throw new Error('No authorization code received from promptAsync');
        }
        
        // Get the code verifier from the request (it's stored internally when PKCE is enabled)
        // Access it via the request's codeVerifier property
        const codeVerifier = (request as any).codeVerifier;
        if (!codeVerifier) {
          console.error('🔴 [Auth] Code verifier not found in request object');
          throw new Error('Code verifier not found. PKCE flow may have failed.');
        }
        
        console.log('🔵 [Auth] Using code verifier from request for token exchange');
        
        // Manual token exchange with the correct code verifier
        // This ensures we use the same code verifier that was used in the authorization request
        const tokenEndpoint = `${hostedUiBase}/oauth2/token`;
        const body = new URLSearchParams({
          grant_type: 'authorization_code',
          client_id: this.config.clientId,
          code: promptResult.params.code,
          redirect_uri: redirectUri,
          code_verifier: codeVerifier,
        });
        
        console.log('🔵 [Auth] Exchanging code for tokens...', {
          hasCode: !!promptResult.params.code,
          hasCodeVerifier: !!codeVerifier,
          codeVerifierLength: codeVerifier?.length || 0,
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
        const tokens = {
          accessToken: tokenData.access_token,
          idToken: tokenData.id_token || '',
          refreshToken: tokenData.refresh_token || '',
          expiresAt: Date.now() + (tokenData.expires_in || 3600) * 1000,
        };
        
        // Extract user info from ID token
        const user = this.extractUserFromToken(tokens.idToken, client);
        
        // Store tokens
        await this.storeTokens(tokens, client, user);
        
        console.log('✅ [Auth] Mobile login successful');
        return { tokens, user };
      } else if (promptResult.type === 'error') {
        const errorMsg = promptResult.error?.message || promptResult.error?.code || 'Authentication failed';
        console.error('🔴 [Auth] promptAsync error:', errorMsg);
        throw new Error(errorMsg);
      } else {
        console.log('🔵 [Auth] Authentication was cancelled by user');
        throw new Error('Authentication was cancelled');
      }
    } catch (error) {
      console.error('🔴 [Auth] promptAsync error:', error);
      // Fallback to manual redirect if promptAsync fails
      console.log('🔵 [Auth] Falling back to manual redirect...');
      
      // Generate PKCE challenge using cross-platform crypto utils
      const codeVerifier = generateRandomString(128);
      const codeChallenge = await generateCodeChallenge(codeVerifier);
      const state = generateRandomString(32);
      const nonce = generateRandomString(32);
      
      // Store code verifier, state, and nonce in AsyncStorage for token exchange
      // CRITICAL: Also store the client so we can retrieve it in the callback
      await AsyncStorage.setItem('pkce_verifier', codeVerifier);
      await AsyncStorage.setItem('oauth_state', state);
      await AsyncStorage.setItem('oauth_nonce', nonce);
      await AsyncStorage.setItem('oauth_redirect_uri', redirectUri);
      await AsyncStorage.setItem('oauth_client', client); // Store client for callback
      console.log('🔵 [Auth] Stored PKCE data in AsyncStorage for fallback flow');
      
      // Build the authorization URL with PKCE
      const params = new URLSearchParams();
      params.set('response_type', 'code');
      params.set('client_id', clientId);
      params.set('redirect_uri', redirectUri);
      params.set('scope', client === 'mayo' ? 'email openid phone' : 'email openid profile');
      params.set('code_challenge_method', 'S256');
      params.set('code_challenge', codeChallenge);
      params.set('state', state);
      params.set('nonce', nonce);
      
      const authUrl = `${hostedUiBase}/oauth2/authorize?${params.toString()}`;
      
      console.log('🔵 [Auth] Fallback: Opening authorization URL manually');
      const canOpen = await Linking.canOpenURL(authUrl);
      if (canOpen) {
        await Linking.openURL(authUrl);
        // Return promise that never resolves (redirect happens, handled by /app/auth.tsx)
        return new Promise(() => {});
      } else {
        throw new Error('Cannot open authorization URL');
      }
    }
  }

  private extractUserFromToken(idToken: string, client: Client): User {
    // Decode JWT token (simple base64 decode)
    try {
      const base64Url = idToken.split('.')[1];
      const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
      const jsonPayload = decodeURIComponent(
        atob(base64)
          .split('')
          .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
          .join('')
      );
      
      const payload = JSON.parse(jsonPayload);
      
      return {
        id: payload.sub || '',
        email: payload.email || '',
        name: payload.name || payload['cognito:username'] || '',
        client,
        poolId: this.config?.userPoolId || '',
      };
    } catch (error) {
      throw new Error('Failed to extract user info from token');
    }
  }

  async storeTokens(tokens: AuthTokens, client: Client, user: User): Promise<void> {
    if (Platform.OS === 'web') {
      // On web, use localStorage (SecureStore doesn't work on web)
      if (typeof window !== 'undefined') {
        localStorage.setItem(TOKEN_STORAGE_KEYS.accessToken, tokens.accessToken);
        localStorage.setItem(TOKEN_STORAGE_KEYS.idToken, tokens.idToken);
        localStorage.setItem(TOKEN_STORAGE_KEYS.refreshToken, tokens.refreshToken);
        localStorage.setItem(TOKEN_STORAGE_KEYS.expiresAt, tokens.expiresAt.toString());
        localStorage.setItem(TOKEN_STORAGE_KEYS.client, client);
        localStorage.setItem(TOKEN_STORAGE_KEYS.user, JSON.stringify(user));
      }
    } else {
      // On native, use SecureStore
      await SecureStore.setItemAsync(TOKEN_STORAGE_KEYS.accessToken, tokens.accessToken);
      await SecureStore.setItemAsync(TOKEN_STORAGE_KEYS.idToken, tokens.idToken);
      await SecureStore.setItemAsync(TOKEN_STORAGE_KEYS.refreshToken, tokens.refreshToken);
      await SecureStore.setItemAsync(TOKEN_STORAGE_KEYS.expiresAt, tokens.expiresAt.toString());
      await SecureStore.setItemAsync(TOKEN_STORAGE_KEYS.client, client);
      await SecureStore.setItemAsync(TOKEN_STORAGE_KEYS.user, JSON.stringify(user));
    }
  }

  async getStoredTokens(): Promise<{ tokens: AuthTokens; user: User; client: Client } | null> {
    try {
      let accessToken: string | null;
      let idToken: string | null;
      let refreshToken: string | null;
      let expiresAtStr: string | null;
      let client: Client | null;
      let userStr: string | null;

      if (Platform.OS === 'web') {
        // On web, use localStorage
        if (typeof window === 'undefined') {
          console.log('🔴 [Auth] getStoredTokens: window is undefined');
          return null;
        }
        accessToken = localStorage.getItem(TOKEN_STORAGE_KEYS.accessToken);
        idToken = localStorage.getItem(TOKEN_STORAGE_KEYS.idToken);
        refreshToken = localStorage.getItem(TOKEN_STORAGE_KEYS.refreshToken);
        expiresAtStr = localStorage.getItem(TOKEN_STORAGE_KEYS.expiresAt);
        client = localStorage.getItem(TOKEN_STORAGE_KEYS.client) as Client | null;
        userStr = localStorage.getItem(TOKEN_STORAGE_KEYS.user);
        
        // Debug: Log what's actually in localStorage
        if (__DEV__) {
          console.log('🔵 [Auth] getStoredTokens - localStorage check:', {
            hasAccessToken: !!accessToken,
            hasIdToken: !!idToken,
            hasRefreshToken: !!refreshToken,
            hasExpiresAt: !!expiresAtStr,
            hasClient: !!client,
            clientValue: client,
            hasUser: !!userStr,
            allKeys: Object.keys(localStorage).filter(k => k.startsWith('auth_')),
          });
        }
      } else {
        // On native, use SecureStore
        accessToken = await SecureStore.getItemAsync(TOKEN_STORAGE_KEYS.accessToken);
        idToken = await SecureStore.getItemAsync(TOKEN_STORAGE_KEYS.idToken);
        refreshToken = await SecureStore.getItemAsync(TOKEN_STORAGE_KEYS.refreshToken);
        expiresAtStr = await SecureStore.getItemAsync(TOKEN_STORAGE_KEYS.expiresAt);
        client = (await SecureStore.getItemAsync(TOKEN_STORAGE_KEYS.client)) as Client | null;
        userStr = await SecureStore.getItemAsync(TOKEN_STORAGE_KEYS.user);
      }

      // Detailed logging of what's missing
      if (!accessToken || !idToken || !refreshToken || !expiresAtStr || !client || !userStr) {
        console.warn('⚠️ [Auth] getStoredTokens - Missing required fields:', {
          hasAccessToken: !!accessToken,
          hasIdToken: !!idToken,
          hasRefreshToken: !!refreshToken,
          hasExpiresAt: !!expiresAtStr,
          hasClient: !!client,
          hasUser: !!userStr,
        });
        return null;
      }

      const tokens: AuthTokens = {
        accessToken,
        idToken,
        refreshToken,
        expiresAt: parseInt(expiresAtStr, 10),
      };

      const user = JSON.parse(userStr) as User;

      // Check if tokens are expired
      if (Date.now() >= tokens.expiresAt) {
        return null; // Tokens expired, need to refresh
      }

      return { tokens, user, client };
    } catch (error) {
      console.error('🔴 [Auth] Error getting stored tokens:', error);
      return null;
    }
  }

  async logout(): Promise<void> {
    if (Platform.OS === 'web') {
      // On web, use localStorage
      if (typeof window !== 'undefined') {
        localStorage.removeItem(TOKEN_STORAGE_KEYS.accessToken);
        localStorage.removeItem(TOKEN_STORAGE_KEYS.idToken);
        localStorage.removeItem(TOKEN_STORAGE_KEYS.refreshToken);
        localStorage.removeItem(TOKEN_STORAGE_KEYS.expiresAt);
        localStorage.removeItem(TOKEN_STORAGE_KEYS.client);
        localStorage.removeItem(TOKEN_STORAGE_KEYS.user);
      }
    } else {
      // On native, use SecureStore
      await SecureStore.deleteItemAsync(TOKEN_STORAGE_KEYS.accessToken);
      await SecureStore.deleteItemAsync(TOKEN_STORAGE_KEYS.idToken);
      await SecureStore.deleteItemAsync(TOKEN_STORAGE_KEYS.refreshToken);
      await SecureStore.deleteItemAsync(TOKEN_STORAGE_KEYS.expiresAt);
      await SecureStore.deleteItemAsync(TOKEN_STORAGE_KEYS.client);
      await SecureStore.deleteItemAsync(TOKEN_STORAGE_KEYS.user);
    }
    this.config = null;
  }
}

export const authService = new AuthService();
