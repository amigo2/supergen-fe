import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';

export default function ScanScreen() {
  const router = useRouter();

  const dummyScans = [
    { id: '1', trayId: '6541-8-005', level: 'Level 1', timestamp: '2024-12-24 10:30 AM', status: 'Validated' },
    { id: '2', trayId: '876-2-9', level: 'Level 0', timestamp: '2024-12-24 09:15 AM', status: 'Pending' },
    { id: '3', trayId: '6496-9-966', level: 'Level 1', timestamp: '2024-12-24 08:45 AM', status: 'Validated' },
    { id: '4', trayId: '6541-9-106', level: 'Level 2', timestamp: '2024-12-23 04:20 PM', status: 'Failed' },
  ];

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView style={styles.scrollView} contentContainerStyle={styles.scrollContent}>
        <View style={styles.header}>
          <Text style={styles.title}>Training</Text>
          <Text style={styles.subtitle}>Training history and validations</Text>
        </View>

        <View style={styles.actionSection}>
          <TouchableOpacity 
            style={styles.scanButton}
            onPress={() => router.push('/spot-check/barcode-scanner')}
          >
            <Ionicons name="scan" size={24} color="#fafafa" />
            <Text style={styles.scanButtonText}>Training</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.divider} />

        <View style={styles.scansList}>
          {dummyScans.map((scan) => (
            <View key={scan.id} style={styles.scanCard}>
              <View style={styles.scanCardHeader}>
                <View style={styles.scanCardHeaderContent}>
                  <Text style={styles.scanCardTitle}>{scan.trayId}</Text>
                  <Text style={styles.scanCardLevel}>{scan.level}</Text>
                </View>
                <View style={[
                  styles.statusBadge,
                  scan.status === 'Validated' ? styles.statusValidated :
                  scan.status === 'Pending' ? styles.statusPending : styles.statusFailed
                ]}>
                  <Text style={styles.statusText}>{scan.status}</Text>
                </View>
              </View>
              <View style={styles.scanCardContent}>
                <View style={styles.scanCardRow}>
                  <Ionicons name="time-outline" size={14} color="#71717a" />
                  <Text style={styles.scanCardText}>{scan.timestamp}</Text>
                </View>
              </View>
            </View>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 32,
  },
  header: {
    marginBottom: 24,
    gap: 8,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    lineHeight: 32,
    color: '#18181b',
    fontFamily: 'Inter',
  },
  subtitle: {
    fontSize: 14,
    fontWeight: '400',
    lineHeight: 20,
    color: '#71717a',
    fontFamily: 'Inter',
  },
  actionSection: {
    marginBottom: 24,
  },
  scanButton: {
    backgroundColor: '#14b8a6',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 9999,
    width: '100%',
  },
  scanButtonText: {
    fontSize: 16,
    fontWeight: '600',
    lineHeight: 24,
    color: '#fafafa',
    fontFamily: 'Inter',
  },
  divider: {
    height: 1,
    backgroundColor: '#c6c6c8',
    marginBottom: 24,
  },
  scansList: {
    gap: 12,
  },
  scanCard: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e4e4e7',
    borderRadius: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  scanCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
  },
  scanCardHeaderContent: {
    flex: 1,
    gap: 4,
  },
  scanCardTitle: {
    fontSize: 16,
    fontWeight: '600',
    lineHeight: 24,
    color: '#09090b',
    fontFamily: 'Inter',
  },
  scanCardLevel: {
    fontSize: 14,
    fontWeight: '400',
    lineHeight: 20,
    color: '#71717a',
    fontFamily: 'Inter',
  },
  statusBadge: {
    paddingVertical: 4,
    paddingHorizontal: 12,
    borderRadius: 9999,
  },
  statusValidated: {
    backgroundColor: '#d1fae5',
  },
  statusPending: {
    backgroundColor: '#fef3c7',
  },
  statusFailed: {
    backgroundColor: '#fee2e2',
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#18181b',
    fontFamily: 'Inter',
  },
  scanCardContent: {
    borderTopWidth: 1,
    borderTopColor: '#e4e4e7',
    padding: 16,
  },
  scanCardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  scanCardText: {
    fontSize: 14,
    fontWeight: '400',
    lineHeight: 20,
    color: '#71717a',
    fontFamily: 'Inter',
  },
});
