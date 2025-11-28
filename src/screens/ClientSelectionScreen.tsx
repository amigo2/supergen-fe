import { View, Text, StyleSheet, TouchableOpacity, Platform } from 'react-native';
import { useAppDispatch } from '../hooks/useAppDispatch';
import { setClient, enableOverride } from '../stores/authSlice';
import { Client } from '../types/auth';
import { useRouter } from 'expo-router';

export default function ClientSelectionScreen() {
  const dispatch = useAppDispatch();
  const router = useRouter();

  const handleClientSelect = (client: Client) => {
    dispatch(setClient(client));
    router.push('/login');
  };

  const handleOverride = (client: Client) => {
    console.log('🔵 [Override] Button clicked for client:', client);
    
    // Use web-compatible confirmation or go straight to override
    if (Platform.OS === 'web') {
      const confirmed = window.confirm(
        `Enable override mode for ${client.toUpperCase()}? This will bypass authentication and allow access without tokens.`
      );
      if (confirmed) {
        console.log('🔵 [Override] Confirmed, enabling override mode');
        dispatch(enableOverride({ client }));
        router.replace('/home');
      } else {
        console.log('🔵 [Override] Cancelled by user');
      }
    } else {
      // For native, use Alert.alert
      const { Alert } = require('react-native');
      Alert.alert(
        'Override Mode',
        `Enable override mode for ${client.toUpperCase()}? This will bypass authentication and allow access without tokens.`,
        [
          {
            text: 'Cancel',
            style: 'cancel',
          },
          {
            text: 'Enable',
            onPress: () => {
              console.log('🔵 [Override] Confirmed, enabling override mode');
              dispatch(enableOverride({ client }));
              router.replace('/home');
            },
          },
        ]
      );
    }
  };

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

      <View style={styles.overrideContainer}>
        <Text style={styles.overrideLabel}>Development Mode</Text>
        <Text style={styles.overrideSubtext}>Bypass authentication (no token required)</Text>
        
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
    marginTop: 48,
    paddingTop: 24,
    borderTopWidth: 1,
    borderTopColor: '#e0e0e0',
    width: '100%',
    maxWidth: 300,
  },
  overrideLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#666',
    marginBottom: 4,
    textAlign: 'center',
  },
  overrideSubtext: {
    fontSize: 12,
    color: '#999',
    marginBottom: 16,
    textAlign: 'center',
  },
  overrideButtonContainer: {
    gap: 12,
  },
  overrideButton: {
    backgroundColor: '#FF9500',
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 6,
    alignItems: 'center',
  },
  overrideButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
});

