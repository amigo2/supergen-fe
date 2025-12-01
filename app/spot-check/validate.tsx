import { View, Text, StyleSheet } from 'react-native';
import { useLocalSearchParams } from 'expo-router';

/**
 * Validation Screen
 * Phase 1: Spot Check Workflow
 * 
 * This screen will:
 * - Display captured image
 * - Submit to ML validation endpoint
 * - Show validation results
 * - Allow saving results
 */
export default function ValidateScreen() {
  const params = useLocalSearchParams();

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Validation</Text>
      <Text style={styles.subtitle}>Processing captured image...</Text>
      
      {params.imageUri && (
        <View style={styles.infoContainer}>
          <Text style={styles.infoText}>
            Image: {params.width}x{params.height}
          </Text>
          <Text style={styles.infoText}>
            Size: {(parseInt(params.size as string) / (1024 * 1024)).toFixed(2)}MB
          </Text>
          <Text style={styles.infoText}>
            Endpoint: {params.useAsyncEndpoint === 'true' ? 'Async' : 'Blocking'}
          </Text>
        </View>
      )}

      {/* TODO: Implement image display, ML validation, and results */}
      <Text style={styles.placeholder}>Validation UI coming soon...</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    padding: 20,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    color: '#666',
    marginBottom: 24,
  },
  infoContainer: {
    backgroundColor: '#f5f5f5',
    padding: 16,
    borderRadius: 8,
    marginBottom: 24,
  },
  infoText: {
    fontSize: 14,
    color: '#666',
    marginBottom: 4,
  },
  placeholder: {
    fontSize: 16,
    color: '#999',
    textAlign: 'center',
    marginTop: 48,
  },
});

