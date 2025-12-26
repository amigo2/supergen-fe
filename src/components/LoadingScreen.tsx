import { View, ActivityIndicator, Text, StyleSheet, SafeAreaView } from 'react-native';

interface LoadingScreenProps {
  message?: string;
  submessage?: string;
}

export default function LoadingScreen({ message = 'Loading...', submessage }: LoadingScreenProps) {
  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.content}>
        <ActivityIndicator size="large" color="#14b8a6" />
        <Text style={styles.message}>{message}</Text>
        {submessage && (
          <Text style={styles.submessage}>{submessage}</Text>
        )}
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
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  message: {
    marginTop: 16,
    fontSize: 16,
    fontWeight: '500',
    lineHeight: 24,
    color: '#18181b',
    fontFamily: 'Inter',
    textAlign: 'center',
  },
  submessage: {
    marginTop: 8,
    fontSize: 14,
    fontWeight: '400',
    lineHeight: 20,
    color: '#71717a',
    fontFamily: 'Inter',
    textAlign: 'center',
  },
});

