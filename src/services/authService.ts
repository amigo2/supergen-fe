import { Platform, Linking } from 'react-native';
import * as AuthSession from 'expo-auth-session';
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CognitoConfig, AuthTokens, User, Client } from '../types/auth';
import { APP_CONFIG } from '../utils/config';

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
      const domainPart = this.config.userPoolId.toLowerCase().replace(/_/g, '');
      hostedUiBase = `https://${domainPart}.auth.${this.config.region}.amazoncognito.com`;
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
      redirectUri = AuthSession.makeRedirectUri({
        scheme: 'scalpel',
        path: 'auth',
      });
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
      // Mayo: ['email', 'openid', 'phone'] (as configured in Cognito)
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
      
      // Generate PKCE challenge (like tray_builder does)
      // Generate code verifier and challenge
      const generateRandomString = (length: number): string => {
        const charset = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';
        let result = '';
        const values = new Uint8Array(length);
        crypto.getRandomValues(values);
        for (let i = 0; i < length; i++) {
          result += charset[values[i] % charset.length];
        }
        return result;
      };

      const base64UrlEncode = (buffer: ArrayBuffer): string => {
        const bytes = new Uint8Array(buffer);
        let binary = '';
        for (let i = 0; i < bytes.length; i++) {
          binary += String.fromCharCode(bytes[i]);
        }
        return btoa(binary)
          .replace(/\+/g, '-')
          .replace(/\//g, '_')
          .replace(/=/g, '');
      };

      const codeVerifier = generateRandomString(128);
      const codeChallenge = await crypto.subtle
        .digest('SHA-256', new TextEncoder().encode(codeVerifier))
        .then(base64UrlEncode);

      // Generate state and nonce (like tray_builder does)
      const state = generateRandomString(32);
      const nonce = generateRandomString(32);
      
      // Store code verifier, state, and nonce in sessionStorage for token exchange
      if (typeof window !== 'undefined') {
        sessionStorage.setItem('pkce_verifier', codeVerifier);
        sessionStorage.setItem('oauth_state', state);
        sessionStorage.setItem('oauth_nonce', nonce);
        sessionStorage.setItem('oauth_redirect_uri', redirectUri); // Store for comparison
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
    
    // For mobile (iOS/Android), also redirect directly (like web)
    // expo-auth-session's promptAsync tries to use the authority endpoint which doesn't work with Cognito
    console.log('🔵 [Auth] Mobile platform - redirecting directly to Cognito Hosted UI');
    
    // Generate PKCE challenge (same as web)
    const generateRandomString = (length: number): string => {
      const charset = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';
      let result = '';
      const values = new Uint8Array(length);
      crypto.getRandomValues(values);
      for (let i = 0; i < length; i++) {
        result += charset[values[i] % charset.length];
      }
      return result;
    };

    const base64UrlEncode = (buffer: ArrayBuffer): string => {
      const bytes = new Uint8Array(buffer);
      let binary = '';
      for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i]);
      }
      return btoa(binary)
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=/g, '');
    };

    const codeVerifier = generateRandomString(128);
    const codeChallenge = await crypto.subtle
      .digest('SHA-256', new TextEncoder().encode(codeVerifier))
      .then(base64UrlEncode);

    // Generate state and nonce
    const state = generateRandomString(32);
    const nonce = generateRandomString(32);
    
    // Store code verifier, state, and nonce in AsyncStorage for token exchange
    await AsyncStorage.setItem('pkce_verifier', codeVerifier);
    await AsyncStorage.setItem('oauth_state', state);
    await AsyncStorage.setItem('oauth_nonce', nonce);
    await AsyncStorage.setItem('oauth_redirect_uri', redirectUri);
    
    // clientId is already validated at the top of the function (line 64)
    // Build the authorization URL with PKCE (exactly like web)
    const params = new URLSearchParams();
    params.set('response_type', 'code');
    params.set('client_id', clientId); // Use validated clientId from top of function
    params.set('redirect_uri', redirectUri);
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
    
    console.log('🔵 [Auth] Mobile authorization URL:', authUrl);
    console.log('🔵 [Auth] Redirecting to Cognito Hosted UI...');
    
    // Use Linking to open the URL (works on both iOS and Android)
    const canOpen = await Linking.canOpenURL(authUrl);
    if (canOpen) {
      await Linking.openURL(authUrl);
    } else {
      throw new Error('Cannot open authorization URL');
    }
    
    // This will never resolve because we're redirecting
    // The actual token exchange happens in /app/auth.tsx callback route
    // Return a promise that never resolves (the redirect happens)
    return new Promise(() => {});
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
    await SecureStore.setItemAsync(TOKEN_STORAGE_KEYS.accessToken, tokens.accessToken);
    await SecureStore.setItemAsync(TOKEN_STORAGE_KEYS.idToken, tokens.idToken);
    await SecureStore.setItemAsync(TOKEN_STORAGE_KEYS.refreshToken, tokens.refreshToken);
    await SecureStore.setItemAsync(TOKEN_STORAGE_KEYS.expiresAt, tokens.expiresAt.toString());
    await SecureStore.setItemAsync(TOKEN_STORAGE_KEYS.client, client);
    await SecureStore.setItemAsync(TOKEN_STORAGE_KEYS.user, JSON.stringify(user));
  }

  async getStoredTokens(): Promise<{ tokens: AuthTokens; user: User; client: Client } | null> {
    try {
      const accessToken = await SecureStore.getItemAsync(TOKEN_STORAGE_KEYS.accessToken);
      const idToken = await SecureStore.getItemAsync(TOKEN_STORAGE_KEYS.idToken);
      const refreshToken = await SecureStore.getItemAsync(TOKEN_STORAGE_KEYS.refreshToken);
      const expiresAtStr = await SecureStore.getItemAsync(TOKEN_STORAGE_KEYS.expiresAt);
      const client = (await SecureStore.getItemAsync(TOKEN_STORAGE_KEYS.client)) as Client | null;
      const userStr = await SecureStore.getItemAsync(TOKEN_STORAGE_KEYS.user);

      if (!accessToken || !idToken || !refreshToken || !expiresAtStr || !client || !userStr) {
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
      return null;
    }
  }

  async logout(): Promise<void> {
    await SecureStore.deleteItemAsync(TOKEN_STORAGE_KEYS.accessToken);
    await SecureStore.deleteItemAsync(TOKEN_STORAGE_KEYS.idToken);
    await SecureStore.deleteItemAsync(TOKEN_STORAGE_KEYS.refreshToken);
    await SecureStore.deleteItemAsync(TOKEN_STORAGE_KEYS.expiresAt);
    await SecureStore.deleteItemAsync(TOKEN_STORAGE_KEYS.client);
    await SecureStore.deleteItemAsync(TOKEN_STORAGE_KEYS.user);
    this.config = null;
  }
}

export const authService = new AuthService();
