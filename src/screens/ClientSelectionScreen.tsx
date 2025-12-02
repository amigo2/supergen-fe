import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useAppDispatch } from '../hooks/useAppDispatch';
import { useAppSelector } from '../hooks/useAppSelector';
import { setClient, enableOverride } from '../stores/authSlice';
import { Client } from '../types/auth';
import { useRouter } from 'expo-router';
import { authService } from '../services/authService';
import { loginSuccess } from '../stores/authSlice';
import LoadingScreen from '../components/LoadingScreen';

export default function ClientSelectionScreen() {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const { isAuthenticated, user, selectedClient: currentClient } = useAppSelector((state) => state.auth);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);

  // Check if user is already authenticated on mount (only once)
  useEffect(() => {
    let mounted = true;

    const checkExistingAuth = async () => {
      // If already authenticated in Redux with client, redirect immediately
      if (isAuthenticated && user && currentClient) {
        console.log('🔵 [ClientSelection] Already authenticated, redirecting to tray-selection');
        if (mounted) {
          router.replace('/spot-check/tray-selection');
        }
        return;
      }

      // Check stored tokens
      try {
        const stored = await authService.getStoredTokens();
        if (stored && stored.user && stored.client && mounted) {
          console.log('🔵 [ClientSelection] Found stored tokens, restoring session');
          // Restore session - this will set selectedClient from user.client
          dispatch(loginSuccess({ user: stored.user, tokens: stored.tokens }));
          // Small delay to ensure Redux state is updated
          setTimeout(() => {
            if (mounted) {
              router.replace('/spot-check/tray-selection');
            }
          }, 100);
        } else if (mounted) {
          setIsCheckingAuth(false);
        }
      } catch (error) {
        console.log('🔵 [ClientSelection] No existing session found');
        if (mounted) {
          setIsCheckingAuth(false);
        }
      }
    };

    checkExistingAuth();

    return () => {
      mounted = false;
    };
  }, []); // Only run once on mount

  // If already authenticated, redirect (but don't check again)
  useEffect(() => {
    if (isAuthenticated && user && currentClient && !isCheckingAuth) {
      router.replace('/spot-check/tray-selection');
    }
  }, [isAuthenticated, user, currentClient, isCheckingAuth, router]);

  const handleClientSelect = async (client: Client) => {
    // If user is already authenticated with the same client, go directly to tray selection
    if (isAuthenticated && user && currentClient === client) {
      console.log('🔵 [ClientSelection] Already authenticated with this client, redirecting to tray-selection');
      router.replace('/spot-check/tray-selection');
      return;
    }

    // Set the client first
    dispatch(setClient(client));

    // If user is authenticated with a different client, they need to logout first
    if (isAuthenticated && user && currentClient !== client) {
      console.log('🔵 [ClientSelection] User authenticated with different client, need to login again');
      // They'll need to login again with the new client
      router.push('/login');
      return;
    }

    // Not authenticated, go to login
    router.push('/login');
  };

  const handleOverride = (client: Client) => {
    console.log('🔵 [ClientSelection] Enabling override mode for client:', client);
    dispatch(enableOverride({ client }));
    router.replace('/spot-check/tray-selection');
  };

  // Show loading while checking auth
  if (isCheckingAuth) {
    return <LoadingScreen message="Checking authentication..." />;
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Select Your Organization</Text>
      <Text style={styles.subtitle}>Choose your organization to continue</Text>
      
      <View style={styles.buttonContainer}>
        <TouchableOpacity
          style={styles.button}
          onPress={() => handleClientSelect('mayo')}
        >
          <Text style={styles.buttonText}>Mayo</Text>
        </TouchableOpacity>
        
        <TouchableOpacity
          style={styles.button}
          onPress={() => handleClientSelect('gmlx')}
        >
          <Text style={styles.buttonText}>GMLX</Text>
        </TouchableOpacity>
      </View>

      {/* Development Mode - Override Authentication */}
      <View style={styles.overrideContainer}>
        <Text style={styles.overrideTitle}>Development Mode</Text>
        <Text style={styles.overrideSubtitle}>Bypass authentication for testing</Text>
        <View style={styles.overrideButtonContainer}>
          <TouchableOpacity
            style={styles.overrideButton}
            onPress={() => handleOverride('mayo')}
          >
            <Text style={styles.overrideButtonText}>Override: Mayo</Text>
          </TouchableOpacity>
          
          <TouchableOpacity
            style={styles.overrideButton}
            onPress={() => handleOverride('gmlx')}
          >
            <Text style={styles.overrideButtonText}>Override: GMLX</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: 20,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    color: '#666',
    marginBottom: 48,
  },
  buttonContainer: {
    width: '100%',
    maxWidth: 300,
    gap: 16,
    marginBottom: 48,
  },
  button: {
    backgroundColor: '#007AFF',
    paddingVertical: 16,
    paddingHorizontal: 32,
    borderRadius: 8,
    alignItems: 'center',
  },
  buttonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
  },
  overrideContainer: {
    width: '100%',
    maxWidth: 300,
    marginTop: 32,
    paddingTop: 24,
    borderTopWidth: 1,
    borderTopColor: '#E5E5E5',
  },
  overrideTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#666',
    marginBottom: 4,
    textAlign: 'center',
  },
  overrideSubtitle: {
    fontSize: 12,
    color: '#999',
    marginBottom: 16,
    textAlign: 'center',
  },
  overrideButtonContainer: {
    flexDirection: 'row',
    gap: 12,
    justifyContent: 'center',
  },
  overrideButton: {
    backgroundColor: '#FF9500',
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 6,
    alignItems: 'center',
    flex: 1,
  },
  overrideButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '500',
  },
});

