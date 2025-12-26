import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, SafeAreaView } from 'react-native';
import { useAppDispatch } from '../hooks/useAppDispatch';
import { useAppSelector } from '../hooks/useAppSelector';
import { setClient, enableOverride } from '../stores/authSlice';
import { Client } from '../types/auth';
import { useRouter } from 'expo-router';
import { authService } from '../services/authService';
import { loginSuccess } from '../stores/authSlice';
import LoadingScreen from '../components/LoadingScreen';
import ScalpelLogo from '../components/ScalpelLogo';
import { Ionicons } from '@expo/vector-icons';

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
        console.log('🔵 [ClientSelection] Already authenticated, redirecting to trays');
        if (mounted) {
          router.replace('/(tabs)/trays');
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
              router.replace('/(tabs)/trays');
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
      router.replace('/(tabs)/trays');
    }
  }, [isAuthenticated, user, currentClient, isCheckingAuth, router]);

  const handleClientSelect = async (client: Client) => {
    // If user is already authenticated with the same client, go directly to trays
    if (isAuthenticated && user && currentClient === client) {
      console.log('🔵 [ClientSelection] Already authenticated with this client, redirecting to trays');
      router.replace('/(tabs)/trays');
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
    router.replace('/(tabs)/trays');
  };

  // Show loading while checking auth
  if (isCheckingAuth) {
    return <LoadingScreen message="Checking authentication..." />;
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.content}>
        {/* Logo Section */}
        <View style={styles.logoContainer}>
          <ScalpelLogo size={120} />
        </View>

        {/* Welcome Section */}
        <View style={styles.welcomeSection}>
          <Text style={styles.welcomeTitle}>Welcome to Scalpel AI</Text>
          <Text style={styles.welcomeSubtitle}>Choose your organization to continue</Text>
        </View>

        {/* Client Selection Cards */}
        <View style={styles.cardsContainer}>
          <TouchableOpacity
            style={styles.clientCard}
            onPress={() => handleClientSelect('mayo')}
            activeOpacity={0.7}
          >
            <View style={styles.cardContent}>
              <View style={styles.cardHeader}>
                <Text style={styles.cardTitle}>Mayo</Text>
                <Ionicons name="chevron-forward" size={20} color="#18181b" />
              </View>
              <Text style={styles.cardDescription}>Mayo Clinic Organization</Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.clientCard}
            onPress={() => handleClientSelect('gmlx')}
            activeOpacity={0.7}
          >
            <View style={styles.cardContent}>
              <View style={styles.cardHeader}>
                <Text style={styles.cardTitle}>GMLX</Text>
                <Ionicons name="chevron-forward" size={20} color="#18181b" />
              </View>
              <Text style={styles.cardDescription}>GMLX Organization</Text>
            </View>
          </TouchableOpacity>
        </View>

        {/* Note */}
        <Text style={styles.noteText}>Only Mayo is currently available</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  content: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 48,
    paddingBottom: 32,
    justifyContent: 'center',
  },
  logoContainer: {
    alignItems: 'center',
    marginBottom: 48,
  },
  welcomeSection: {
    alignItems: 'center',
    marginBottom: 48,
    gap: 8,
  },
  welcomeTitle: {
    fontSize: 28,
    fontWeight: '700',
    lineHeight: 36,
    color: '#18181b',
    textAlign: 'center',
    fontFamily: 'Inter',
    letterSpacing: -0.5,
  },
  welcomeSubtitle: {
    fontSize: 16,
    fontWeight: '400',
    lineHeight: 24,
    color: '#71717a',
    textAlign: 'center',
    fontFamily: 'Inter',
  },
  cardsContainer: {
    width: '100%',
    gap: 16,
    marginBottom: 32,
  },
  clientCard: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e4e4e7',
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  cardContent: {
    padding: 20,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  cardTitle: {
    fontSize: 20,
    fontWeight: '600',
    lineHeight: 28,
    color: '#18181b',
    fontFamily: 'Inter',
    letterSpacing: -0.3,
  },
  cardDescription: {
    fontSize: 14,
    fontWeight: '400',
    lineHeight: 20,
    color: '#71717a',
    fontFamily: 'Inter',
  },
  noteText: {
    fontSize: 14,
    fontWeight: '400',
    lineHeight: 20,
    color: '#71717a',
    textAlign: 'center',
    fontFamily: 'Inter',
    fontStyle: 'italic',
  },
});

