import { Platform } from 'react-native';
import * as AuthSession from 'expo-auth-session';
import * as SecureStore from 'expo-secure-store';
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

    // Validate configuration
    if (!this.config.userPoolId || !this.config.clientId) {
      throw new Error(`Missing ${client} Cognito configuration. Please set environment variables.`);
    }

    // Build Hosted UI domain (Cognito uses Hosted UI for OAuth)
    // Format: {poolId}.auth.{region}.amazoncognito.com
    // Pool ID format: region_poolId (e.g., eu-west-2_meYJjtzmQ)
    let hostedUiDomain: string;
    if (this.config.domain) {
      hostedUiDomain = this.config.domain;
    } else {
      // Construct domain from pool ID
      // Pool ID is like "eu-west-2_meYJjtzmQ", domain should be "eu-west-2_meYJjtzmQ.auth.eu-west-2.amazoncognito.com"
      hostedUiDomain = `${this.config.userPoolId}.auth.${this.config.region}.amazoncognito.com`;
    }
    const hostedUiBase = `https://${hostedUiDomain}`;
    
    // Use Hosted UI discovery endpoint (cognito-idp doesn't expose discovery)
    const discoveryUrl = `${hostedUiBase}/.well-known/openid-configuration`;
    
    // Build redirect URI
    // For web, expo-auth-session uses the current origin
    // For mobile, it uses the app scheme
    let redirectUri: string;
    if (Platform.OS === 'web') {
      // On web, makeRedirectUri uses window.location.origin
      redirectUri = AuthSession.makeRedirectUri({
        path: 'auth',
      });
      // Ensure it's a valid URL (fallback if makeRedirectUri returns undefined)
      if (!redirectUri || redirectUri === 'undefined' || redirectUri.includes('undefined')) {
        const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:8081';
        redirectUri = `${origin}/auth`;
      }
    } else {
      // On mobile, use custom scheme
      redirectUri = AuthSession.makeRedirectUri({
        scheme: 'scalpel',
        path: 'auth',
      });
    }
    
    console.log('🔵 [Auth] Redirect URI:', redirectUri);
    console.log('🔵 [Auth] Discovery URL:', discoveryUrl);
    console.log('🔵 [Auth] Hosted UI Domain:', hostedUiDomain);
    console.log('🔵 [Auth] Config:', {
      clientId: this.config.clientId.substring(0, 10) + '...',
      userPoolId: this.config.userPoolId,
      region: this.config.region,
      domain: this.config.domain || '(constructed)',
    });

    const request = new AuthSession.AuthRequest({
      clientId: this.config.clientId,
      scopes: ['openid', 'email', 'profile'],
      redirectUri,
      responseType: AuthSession.ResponseType.Code,
      usePKCE: true,
    });

    // Fetch discovery document
    let discovery;
    try {
      discovery = await AuthSession.fetchDiscoveryAsync(discoveryUrl);
      console.log('🔵 [Auth] Discovery fetched successfully');
    } catch (error) {
      console.error('🔴 [Auth] Discovery fetch failed:', error);
      throw new Error(
        `Failed to fetch Cognito discovery document. Please verify the Hosted UI domain is correct. ` +
        `Discovery URL: ${discoveryUrl}. ` +
        `If using a custom domain, set EXPO_PUBLIC_${client.toUpperCase()}_DOMAIN in .env`
      );
    }
    const result = await request.promptAsync(discovery, {
      useProxy: Platform.OS === 'web',
    });

    if (result.type !== 'success') {
      throw new Error('Authentication cancelled or failed');
    }

    const tokenResponse = await AuthSession.exchangeCodeAsync(
      {
        clientId: this.config.clientId,
        code: result.params.code,
        redirectUri,
        extraParams: {},
      },
      discovery
    );

    const tokens: AuthTokens = {
      accessToken: tokenResponse.accessToken,
      idToken: tokenResponse.idToken || '',
      refreshToken: tokenResponse.refreshToken || '',
      expiresAt: Date.now() + (tokenResponse.expiresIn || 3600) * 1000,
    };

    // Extract user info from ID token
    const user = this.extractUserFromToken(tokenResponse.idToken || '', client);

    // Store tokens securely
    await this.storeTokens(tokens, client, user);

    return { tokens, user };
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
