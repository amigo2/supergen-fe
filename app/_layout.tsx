import { Slot } from 'expo-router';
import { Provider } from 'react-redux';
import { store } from '../src/stores/store';
import { useApiClient } from '../src/hooks/useApiClient';
import { Platform } from 'react-native';
import { useEffect } from 'react';

// Import global CSS for web
if (Platform.OS === 'web') {
  require('../global.css');
}

function AppContent() {
  useApiClient(); // Initialize API client with auth token

  // Load Inter font for web
  useEffect(() => {
    if (Platform.OS === 'web') {
      // Inject Google Fonts link for Inter
      const link = document.createElement('link');
      link.href = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap';
      link.rel = 'stylesheet';
      document.head.appendChild(link);

      // Apply Inter font to body
      document.body.style.fontFamily = "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', 'Oxygen', 'Ubuntu', 'Cantarell', 'Fira Sans', 'Droid Sans', 'Helvetica Neue', sans-serif";
      document.body.style.webkitFontSmoothing = 'antialiased';
      document.body.style.mozOsxFontSmoothing = 'grayscale';

      return () => {
        // Cleanup
        if (document.head.contains(link)) {
          document.head.removeChild(link);
        }
      };
    }
  }, []);

  return <Slot />;
}

export default function RootLayout() {
  return (
    <Provider store={store}>
      <AppContent />
    </Provider>
  );
}
