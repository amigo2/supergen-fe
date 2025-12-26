import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

export default function TrackingScreen() {
  const dummyTracking = [
    { id: '1', trayId: '6541-8-005', location: 'OR-101', status: 'In Use', lastUpdate: '2 hours ago' },
    { id: '2', trayId: '876-2-9', location: 'OR-203', status: 'Available', lastUpdate: '5 hours ago' },
    { id: '3', trayId: '6496-9-966', location: 'Storage-A', status: 'Cleaning', lastUpdate: '1 day ago' },
    { id: '4', trayId: '6541-9-106', location: 'OR-102', status: 'In Use', lastUpdate: '30 minutes ago' },
  ];

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView style={styles.scrollView} contentContainerStyle={styles.scrollContent}>
        <View style={styles.header}>
          <Text style={styles.title}>Tray Tracking</Text>
          <Text style={styles.subtitle}>Monitor tray locations and status</Text>
        </View>

        <View style={styles.statsContainer}>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>In Use</Text>
            <Text style={styles.statValue}>12</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Available</Text>
            <Text style={styles.statValue}>8</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Cleaning</Text>
            <Text style={styles.statValue}>3</Text>
          </View>
        </View>

        <View style={styles.divider} />

        <View style={styles.trackingList}>
          {dummyTracking.map((item) => (
            <View key={item.id} style={styles.trackingCard}>
              <View style={styles.trackingCardHeader}>
                <View style={styles.trackingCardHeaderContent}>
                  <Text style={styles.trackingCardTitle}>{item.trayId}</Text>
                  <View style={styles.trackingCardLocation}>
                    <Ionicons name="location" size={14} color="#71717a" />
                    <Text style={styles.trackingCardLocationText}>{item.location}</Text>
                  </View>
                </View>
                <View style={[
                  styles.statusBadge,
                  item.status === 'In Use' ? styles.statusInUse :
                  item.status === 'Available' ? styles.statusAvailable : styles.statusCleaning
                ]}>
                  <Text style={styles.statusText}>{item.status}</Text>
                </View>
              </View>
              <View style={styles.trackingCardContent}>
                <View style={styles.trackingCardRow}>
                  <Ionicons name="time-outline" size={14} color="#71717a" />
                  <Text style={styles.trackingCardText}>Last update: {item.lastUpdate}</Text>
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
  statsContainer: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 24,
  },
  statCard: {
    flex: 1,
    backgroundColor: '#f9fafb',
    padding: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e4e4e7',
    alignItems: 'center',
  },
  statLabel: {
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 16,
    color: '#71717a',
    fontFamily: 'Inter',
    marginBottom: 4,
  },
  statValue: {
    fontSize: 24,
    fontWeight: '700',
    lineHeight: 32,
    color: '#18181b',
    fontFamily: 'Inter',
  },
  divider: {
    height: 1,
    backgroundColor: '#c6c6c8',
    marginBottom: 24,
  },
  trackingList: {
    gap: 12,
  },
  trackingCard: {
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
  trackingCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
  },
  trackingCardHeaderContent: {
    flex: 1,
    gap: 4,
  },
  trackingCardTitle: {
    fontSize: 16,
    fontWeight: '600',
    lineHeight: 24,
    color: '#09090b',
    fontFamily: 'Inter',
  },
  trackingCardLocation: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  trackingCardLocationText: {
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
  statusInUse: {
    backgroundColor: '#fee2e2',
  },
  statusAvailable: {
    backgroundColor: '#d1fae5',
  },
  statusCleaning: {
    backgroundColor: '#fef3c7',
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#18181b',
    fontFamily: 'Inter',
  },
  trackingCardContent: {
    borderTopWidth: 1,
    borderTopColor: '#e4e4e7',
    padding: 16,
  },
  trackingCardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  trackingCardText: {
    fontSize: 14,
    fontWeight: '400',
    lineHeight: 20,
    color: '#71717a',
    fontFamily: 'Inter',
  },
});
