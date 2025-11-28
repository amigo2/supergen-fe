// Authentication types

export type Client = 'mayo' | 'gmlx';

export interface CognitoConfig {
  client: Client;
  userPoolId: string;
  clientId: string;
  region: string;
  domain: string;
}

export interface AuthTokens {
  accessToken: string;
  idToken: string;
  refreshToken: string;
  expiresAt: number; // Unix timestamp
}

export interface User {
  id: string;
  email: string;
  name?: string;
  client: Client;
  poolId: string;
}

export interface AuthState {
  isAuthenticated: boolean;
  isLoading: boolean;
  user: User | null;
  tokens: AuthTokens | null;
  selectedClient: Client | null;
  error: string | null;
  overrideMode: boolean; // Bypass authentication (similar to tray_builder machine config override)
}

