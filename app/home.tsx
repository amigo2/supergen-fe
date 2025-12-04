import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useAppSelector } from '../src/hooks/useAppSelector';
import { useAppDispatch } from '../src/hooks/useAppDispatch';
import { logout } from '../src/stores/authSlice';
import { authService } from '../src/services/authService';
import { useRouter } from 'expo-router';
import ScalpelLogo from '../src/components/ScalpelLogo';

export default function HomeScreen() {
  const { user } = useAppSelector((state) => state.auth);
  const dispatch = useAppDispatch();
  const router = useRouter();

  const handleLogout = async () => {
    // Clear tokens and logout
    await authService.logout();
    dispatch(logout());
    router.replace('/client-selection');
  };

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
        
        {user && (
          <>
            <Text style={styles.userInfo}>Logged in as: {user.email}</Text>
            <Text style={styles.userInfo}>Organization: {user.client.toUpperCase()}</Text>
          </>
        )}

        <View style={styles.workflowContainer}>
          <TouchableOpacity
            style={styles.workflowButton}
            onPress={() => router.push('/spot-check/tray-selection')}
          >
            <Text style={styles.workflowButtonText}>Start Spot Check</Text>
            <Text style={styles.workflowButtonSubtext}>Validate tray contents</Text>
          </TouchableOpacity>
        </View>
        
        <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
          <Text style={styles.logoutButtonText}>Logout</Text>
        </TouchableOpacity>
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
    marginBottom: 24,
  },
  welcomeText: {
    fontSize: 32,
    fontWeight: '700',
    color: '#fff',
    textAlign: 'center',
    letterSpacing: 0.5,
    lineHeight: 40,
  },
  userInfo: {
    fontSize: 16,
    color: '#fff',
    marginBottom: 8,
    opacity: 0.9,
    textAlign: 'center',
  },
  workflowContainer: {
    marginTop: 32,
    width: '100%',
    maxWidth: 320,
  },
  workflowButton: {
    backgroundColor: '#9333EA',
    paddingVertical: 22,
    paddingHorizontal: 32,
    borderRadius: 12,
    alignItems: 'center',
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  workflowButtonText: {
    color: '#fff',
    fontSize: 22,
    fontWeight: '700',
    marginBottom: 4,
    letterSpacing: 0.5,
  },
  workflowButtonSubtext: {
    color: '#fff',
    fontSize: 14,
    opacity: 0.9,
  },
  logoutButton: {
    marginTop: 32,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  logoutButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});

