import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useAppDispatch } from '../hooks/useAppDispatch';
import { useAppSelector } from '../hooks/useAppSelector';
import { setClient, enableOverride } from '../stores/authSlice';
import { Client } from '../types/auth';
import { useRouter } from 'expo-router';
import { authService } from '../services/authService';
import { loginSuccess } from '../stores/authSlice';
import LoadingScreen from '../components/LoadingScreen';
import ScalpelLogo from '../components/ScalpelLogo';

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
    <LinearGradient
      colors={['#9333EA', '#EC4899']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.container}
    >
      <View style={styles.content}>
        <ScalpelLogo size={200} />
        <View style={styles.welcomeContainer}>
          <Text style={styles.welcomeText}>Welcome</Text>
          <Text style={styles.welcomeText}>to</Text>
          <Text style={styles.welcomeText}>Scalpel AI</Text>
        </View>
        <Text style={styles.subtitle}>Choose your organization to continue</Text>
        <Text style={styles.noteText}>Only Mayo is currently available</Text>
        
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
        {/* Commented out - not visible in production */}
        {/*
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
        */}
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  welcomeContainer: {
    alignItems: 'center',
    marginTop: 16,
    marginBottom: 8,
  },
  welcomeText: {
    fontSize: 32,
    fontWeight: '700',
    color: '#fff',
    textAlign: 'center',
    letterSpacing: 0.5,
    lineHeight: 40,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    marginTop: 8,
    marginBottom: 12,
    color: '#fff',
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 18,
    color: '#fff',
    marginBottom: 5,
    textAlign: 'center',
    opacity: 0.9,
  },
  noteText: {
    fontSize: 14,
    color: '#fff',
    textAlign: 'center',
    marginBottom: 64,
    opacity: 0.8,
    fontStyle: 'italic',
  },
  buttonContainer: {
    width: '100%',
    maxWidth: 320,
    gap: 16,
    marginBottom: 48,
  },
  button: {
    backgroundColor: '#9333EA',
    paddingVertical: 18,
    paddingHorizontal: 32,
    borderRadius: 12,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  buttonText: {
    color: '#fff',
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  overrideContainer: {
    width: '100%',
    maxWidth: 320,
    marginTop: 32,
    paddingTop: 24,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.3)',
  },
  overrideTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#fff',
    marginBottom: 4,
    textAlign: 'center',
    opacity: 0.9,
  },
  overrideSubtitle: {
    fontSize: 12,
    color: '#fff',
    marginBottom: 16,
    textAlign: 'center',
    opacity: 0.7,
  },
  overrideButtonContainer: {
    flexDirection: 'row',
    gap: 12,
    justifyContent: 'center',
  },
  overrideButton: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 8,
    alignItems: 'center',
    flex: 1,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  overrideButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
});

