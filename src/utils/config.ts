// App configuration

export const APP_CONFIG = {
  apiBaseUrl: process.env.EXPO_PUBLIC_API_URL || 'https://api.scalpel.ai',
  
  // Cognito configurations will be set via environment variables
  cognito: {
    mayo: {
      userPoolId: process.env.EXPO_PUBLIC_MAYO_USER_POOL_ID || '',
      clientId: process.env.EXPO_PUBLIC_MAYO_CLIENT_ID || '',
      region: process.env.EXPO_PUBLIC_MAYO_REGION || 'us-east-1',
      domain: process.env.EXPO_PUBLIC_MAYO_DOMAIN || '',
    },
    gmlx: {
      userPoolId: process.env.EXPO_PUBLIC_GMLX_USER_POOL_ID || '',
      clientId: process.env.EXPO_PUBLIC_GMLX_CLIENT_ID || '',
      region: process.env.EXPO_PUBLIC_GMLX_REGION || 'us-east-1',
      domain: process.env.EXPO_PUBLIC_GMLX_DOMAIN || '',
    },
  },
};

