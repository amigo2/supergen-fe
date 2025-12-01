// Helper function to clean environment variables (remove all whitespace)
function cleanEnvVar(value: string | undefined): string {
  if (!value) return '';
  // Remove all whitespace (spaces, tabs, newlines, etc.)
  return value.trim().replace(/\s+/g, '');
}

// App configuration

export const APP_CONFIG = {
  apiBaseUrl: process.env.EXPO_PUBLIC_API_URL || 'https://api.scalpel.ai',
  
  // Cognito configurations will be set via environment variables
  // All values are cleaned to remove any whitespace
  cognito: {
    mayo: {
      userPoolId: cleanEnvVar(process.env.EXPO_PUBLIC_MAYO_USER_POOL_ID) || '',
      clientId: cleanEnvVar(process.env.EXPO_PUBLIC_MAYO_CLIENT_ID) || '',
      region: cleanEnvVar(process.env.EXPO_PUBLIC_MAYO_REGION) || 'us-east-1',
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

