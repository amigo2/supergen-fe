import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useAppSelector } from '../src/hooks/useAppSelector';
import { useAppDispatch } from '../src/hooks/useAppDispatch';
import { logout, disableOverride } from '../src/stores/authSlice';
import { authService } from '../src/services/authService';
import { useRouter } from 'expo-router';

export default function HomeScreen() {
  const { user, overrideMode } = useAppSelector((state) => state.auth);
  const dispatch = useAppDispatch();
  const router = useRouter();

  const handleLogout = async () => {
    if (overrideMode) {
      // In override mode, just disable override and go back to client selection
      dispatch(disableOverride());
    } else {
      // Normal logout - clear tokens
      await authService.logout();
      dispatch(logout());
    }
    router.replace('/client-selection');
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Welcome to Scalpel</Text>
      
      {overrideMode && (
        <View style={styles.overrideBanner}>
          <Text style={styles.overrideBannerText}>🔒 OVERRIDE MODE</Text>
          <Text style={styles.overrideBannerSubtext}>Authentication bypassed - No token required</Text>
        </View>
      )}
      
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
        <Text style={styles.logoutButtonText}>
          {overrideMode ? 'Exit Override Mode' : 'Logout'}
        </Text>
      </TouchableOpacity>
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
    fontSize: 28,
    fontWeight: 'bold',
    marginBottom: 24,
  },
  userInfo: {
    fontSize: 16,
    color: '#666',
    marginBottom: 8,
  },
  workflowContainer: {
    marginTop: 32,
    width: '100%',
    maxWidth: 300,
  },
  workflowButton: {
    backgroundColor: '#007AFF',
    paddingVertical: 20,
    paddingHorizontal: 32,
    borderRadius: 12,
    alignItems: 'center',
    marginBottom: 16,
  },
  workflowButtonText: {
    color: '#fff',
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  workflowButtonSubtext: {
    color: '#fff',
    fontSize: 14,
    opacity: 0.9,
  },
  overrideBanner: {
    backgroundColor: '#FF9500',
    padding: 16,
    borderRadius: 8,
    marginBottom: 24,
    width: '100%',
    maxWidth: 300,
    alignItems: 'center',
  },
  overrideBannerText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  overrideBannerSubtext: {
    color: '#fff',
    fontSize: 12,
    opacity: 0.9,
  },
  logoutButton: {
    marginTop: 32,
    backgroundColor: '#d32f2f',
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 8,
  },
  logoutButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});

