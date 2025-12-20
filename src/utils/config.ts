import { Platform } from 'react-native';

// Helper function to clean environment variables (remove all whitespace)
function cleanEnvVar(value: string | undefined): string {
  if (!value) return '';
  // Remove all whitespace (spaces, tabs, newlines, etc.)
  return value.trim().replace(/\s+/g, '');
}

// App configuration

// Default to local backend for development, remote for production
const getDefaultApiUrl = () => {
  // Always default to localhost in development
  if (__DEV__) {
    // WEB SPECIFIC: Always use localhost for web to avoid CORS/Network issues with LAN IPs
    if (Platform.OS === 'web') {
      console.log('🔵 [Config] Web detected, forcing localhost for API');
      return 'http://localhost:5003';
    }

    // Check if we have a local IP override for physical device testing (highest priority)
    // For physical devices, use your Mac's local IP instead of localhost
    // Set EXPO_PUBLIC_LOCAL_IP to your Mac's IP (e.g., 192.168.1.131)
    const localIp = process.env.EXPO_PUBLIC_LOCAL_IP;
    if (localIp) {
      console.log('🔵 [Config] Using local IP for physical device:', localIp);
      return `http://${localIp}:5003`;
    }

    // Check for explicit API URL (only if LOCAL_IP is not set)
    const envUrl = process.env.EXPO_PUBLIC_API_URL;
    if (envUrl) {
      console.log('🔵 [Config] Using API URL from env var:', envUrl);
      return envUrl;
    }

    // Default: use localhost (works for simulator/emulator)
    console.log('🔵 [Config] Using default localhost API URL');
    return 'http://localhost:5003';
  }
  // Production: use env var, Lambda Function URL, or default to API Lambda
  // Lambda Function URL will be set via environment variable in production
  // Default to API Lambda Function URL (not ML Lambda - that's for validation endpoints)
  return process.env.EXPO_PUBLIC_API_URL || process.env.EXPO_PUBLIC_LAMBDA_FUNCTION_URL || 'https://kxttz3ig5h7pqelhipskxzgcli0tjpgm.lambda-url.eu-west-2.on.aws';
};

// Get ML Lambda URL (for validation endpoints) - defaults to local ML service in dev
const getMlApiUrl = () => {
  // In development, prioritize local IP override, then localhost
  if (__DEV__) {
    // WEB SPECIFIC: Always use localhost for web to avoid CORS/Network issues with LAN IPs
    if (Platform.OS === 'web') {
      console.log('🔵 [Config] Web detected, forcing localhost for ML service');
      return 'http://localhost:5004';
    }

    // Check if we have a local IP override for physical device testing (highest priority)
    const localIp = process.env.EXPO_PUBLIC_LOCAL_IP;
    if (localIp) {
      console.log('🔵 [Config] Using local IP for ML service:', localIp);
      return `http://${localIp}:5004`;
    }

    // Check for explicit ML API URL (only if LOCAL_IP is not set)
    const envUrl = process.env.EXPO_PUBLIC_ML_API_URL;
    if (envUrl) {
      console.log('🔵 [Config] Using ML API URL from env var:', envUrl);
      return envUrl;
    }

    // Default: use localhost ML service (port 5004)
    console.log('🔵 [Config] Using default localhost ML API URL');
    return 'http://localhost:5004';
  }

  // Production: use env var, Lambda Function URL, or fallback to ML Lambda URL
  const mlUrl = process.env.EXPO_PUBLIC_ML_API_URL || process.env.EXPO_PUBLIC_ML_LAMBDA_FUNCTION_URL;
  if (mlUrl) {
    return mlUrl;
  }
  // Fallback to ML Lambda Function URL (validation endpoints are on ML Lambda, not API Lambda)
  console.log('⚠️ [Config] ML API URL not set in env vars, using hardcoded ML Lambda URL');
  return 'https://g2wgmpepfskfs4ayfrbw4kln6i0brcdy.lambda-url.eu-west-2.on.aws';
};

export const APP_CONFIG = {
  apiBaseUrl: getDefaultApiUrl(),
  mlApiBaseUrl: getMlApiUrl(), // ML Lambda URL for validation endpoints

  // Helper to detect if we're using local inference (for full quality processing)
  isLocalInference: () => {
    const mlUrl = getMlApiUrl();
    return mlUrl.includes('localhost') || mlUrl.includes('127.0.0.1') || (__DEV__ && !mlUrl.includes('lambda-url'));
  },

  // Cognito configurations will be set via environment variables
  // All values are cleaned to remove any whitespace
  cognito: {
    mayo: {
      userPoolId: cleanEnvVar(process.env.EXPO_PUBLIC_MAYO_USER_POOL_ID) || 'eu-west-2_meYJjtzmQ',
      clientId: cleanEnvVar(process.env.EXPO_PUBLIC_MAYO_CLIENT_ID) || '2mkbkgd8ndqrfcaktc99uhfn4t',
      region: cleanEnvVar(process.env.EXPO_PUBLIC_MAYO_REGION) || 'eu-west-2',
      domain: cleanEnvVar(process.env.EXPO_PUBLIC_MAYO_DOMAIN) || '',
    },
    gmlx: {
      userPoolId: cleanEnvVar(process.env.EXPO_PUBLIC_GMLX_USER_POOL_ID) || '',
      clientId: cleanEnvVar(process.env.EXPO_PUBLIC_GMLX_CLIENT_ID) || '',
      region: cleanEnvVar(process.env.EXPO_PUBLIC_GMLX_REGION) || 'us-east-1',
      domain: cleanEnvVar(process.env.EXPO_PUBLIC_GMLX_DOMAIN) || '',
    },
  },
};

// Debug: Log environment variable loading (only in development)
if (__DEV__) {
  console.log('🔵 [Config] API Base URL:', APP_CONFIG.apiBaseUrl);
  console.log('🔵 [Config] ML API Base URL:', APP_CONFIG.mlApiBaseUrl);
  console.log('🔵 [Config] Environment variables loaded:', {
    mayo: {
      hasUserPoolId: !!APP_CONFIG.cognito.mayo.userPoolId,
      userPoolIdLength: APP_CONFIG.cognito.mayo.userPoolId.length,
      hasClientId: !!APP_CONFIG.cognito.mayo.clientId,
      clientIdLength: APP_CONFIG.cognito.mayo.clientId.length,
      clientIdPreview: APP_CONFIG.cognito.mayo.clientId.substring(0, 10) + '...',
      hasRegion: !!APP_CONFIG.cognito.mayo.region,
      region: APP_CONFIG.cognito.mayo.region,
    },
    gmlx: {
      hasUserPoolId: !!APP_CONFIG.cognito.gmlx.userPoolId,
      userPoolIdLength: APP_CONFIG.cognito.gmlx.userPoolId.length,
      hasClientId: !!APP_CONFIG.cognito.gmlx.clientId,
      clientIdLength: APP_CONFIG.cognito.gmlx.clientId.length,
      clientIdPreview: APP_CONFIG.cognito.gmlx.clientId.substring(0, 10) + '...',
      hasRegion: !!APP_CONFIG.cognito.gmlx.region,
      region: APP_CONFIG.cognito.gmlx.region,
    },
    rawEnvVars: {
      mayoClientId: process.env.EXPO_PUBLIC_MAYO_CLIENT_ID ? 'SET' : 'NOT SET',
      gmlxClientId: process.env.EXPO_PUBLIC_GMLX_CLIENT_ID ? 'SET' : 'NOT SET',
    },
  });
}

