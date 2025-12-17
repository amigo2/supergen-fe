import { View, ActivityIndicator, Text, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

interface LoadingScreenProps {
  message?: string;
  submessage?: string;
}

export default function LoadingScreen({ message = 'Loading...', submessage }: LoadingScreenProps) {
  return (
    <LinearGradient
      colors={['#9333EA', '#EC4899']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.container}
    >
      <View style={styles.content}>
        <ActivityIndicator size="large" color="#fff" />
        <Text style={styles.message}>{message}</Text>
        {submessage && (
          <Text style={styles.submessage}>{submessage}</Text>
        )}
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
  },
  message: {
    marginTop: 16,
    fontSize: 18,
    color: '#fff',
    fontWeight: '600',
    opacity: 0.9,
  },
  submessage: {
    marginTop: 8,
    fontSize: 14,
    color: '#fff',
    fontWeight: '400',
    opacity: 0.8,
  },
});

