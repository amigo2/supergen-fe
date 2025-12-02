import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { useEffect, useRef } from 'react';

interface AuthDebugScreenProps {
  messages: string[];
  status: 'processing' | 'success' | 'error';
}

export default function AuthDebugScreen({ messages, status }: AuthDebugScreenProps) {
  const statusColor = status === 'success' ? '#34C759' : status === 'error' ? '#FF3B30' : '#007AFF';
  const scrollViewRef = useRef<ScrollView>(null);
  
  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    if (messages.length > 0 && scrollViewRef.current) {
      setTimeout(() => {
        scrollViewRef.current?.scrollToEnd({ animated: true });
      }, 100);
    }
  }, [messages.length]);
  
  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>🔍 Auth Debug</Text>
        <View style={[styles.statusBadge, { backgroundColor: statusColor }]}>
          <Text style={styles.statusText}>{status.toUpperCase()}</Text>
        </View>
        <Text style={styles.messageCount}>{messages.length} logs</Text>
      </View>
      
      <ScrollView 
        ref={scrollViewRef}
        style={styles.logContainer} 
        contentContainerStyle={styles.logContent}
      >
        {messages.map((msg, index) => (
          <Text key={index} style={styles.logLine}>
            {msg}
          </Text>
        ))}
        {messages.length === 0 && (
          <Text style={styles.emptyLog}>Waiting for logs...</Text>
        )}
      </ScrollView>
      
      <View style={styles.footer}>
        <Text style={styles.footerText}>
          {status === 'processing' && 'Processing authentication...'}
          {status === 'success' && '✅ Authentication successful! Redirecting...'}
          {status === 'error' && '❌ Authentication failed'}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1C1C1E',
    padding: 16,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#38383A',
  },
  title: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#FFF',
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  statusText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '600',
  },
  messageCount: {
    color: '#999',
    fontSize: 12,
    marginLeft: 8,
  },
  logContainer: {
    flex: 1,
    backgroundColor: '#000',
    borderRadius: 8,
    padding: 12,
    marginBottom: 16,
  },
  logContent: {
    paddingBottom: 8,
  },
  logLine: {
    fontFamily: 'monospace',
    fontSize: 12,
    color: '#0F0',
    marginBottom: 4,
    lineHeight: 18,
  },
  emptyLog: {
    fontFamily: 'monospace',
    fontSize: 12,
    color: '#666',
    fontStyle: 'italic',
  },
  footer: {
    padding: 12,
    backgroundColor: '#2C2C2E',
    borderRadius: 8,
  },
  footerText: {
    color: '#FFF',
    fontSize: 14,
    textAlign: 'center',
  },
});

