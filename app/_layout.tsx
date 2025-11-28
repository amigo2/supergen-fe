import { Slot } from 'expo-router';
import { Provider } from 'react-redux';
import { store } from '../src/stores/store';
import { useApiClient } from '../src/hooks/useApiClient';

function AppContent() {
  useApiClient(); // Initialize API client with auth token
  return <Slot />;
}

export default function RootLayout() {
  return (
    <Provider store={store}>
      <AppContent />
    </Provider>
  );
}
