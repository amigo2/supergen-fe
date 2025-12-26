import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

export default function AlertsScreen() {
  const dummyAlerts = [
    { 
      id: '1', 
      type: 'warning', 
      title: 'Low Confidence Validation', 
      message: 'Tray 6541-8-005 Level 1 validation had low confidence scores',
      timestamp: '2 hours ago',
      read: false
    },
    { 
      id: '2', 
      type: 'error', 
      title: 'Missing Instruments Detected', 
      message: 'Tray 876-2-9 Level 0 is missing 2 instruments',
      timestamp: '5 hours ago',
      read: false
    },
    { 
      id: '3', 
      type: 'info', 
      title: 'Tray Cleaned', 
      message: 'Tray 6496-9-966 has been cleaned and is ready for use',
      timestamp: '1 day ago',
      read: true
    },
  ];

  const getAlertIcon = (type: string) => {
    switch (type) {
      case 'error':
        return 'alert-circle';
      case 'warning':
        return 'warning';
      default:
        return 'information-circle';
    }
  };

  const getAlertColor = (type: string) => {
    switch (type) {
      case 'error':
        return '#ef4444';
      case 'warning':
        return '#f59e0b';
      default:
        return '#14b8a6';
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView style={styles.scrollView} contentContainerStyle={styles.scrollContent}>
        <View style={styles.header}>
          <Text style={styles.title}>Alerts</Text>
          <Text style={styles.subtitle}>3 unread alerts</Text>
        </View>

        <View style={styles.actionSection}>
          <TouchableOpacity style={styles.markAllReadButton}>
            <Ionicons name="checkmark-done" size={16} color="#14b8a6" />
            <Text style={styles.markAllReadText}>Mark all as read</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.divider} />

        <View style={styles.alertsList}>
          {dummyAlerts.map((alert) => (
            <TouchableOpacity 
              key={alert.id} 
              style={[styles.alertCard, !alert.read && styles.alertCardUnread]}
              activeOpacity={0.7}
            >
              <View style={styles.alertCardHeader}>
                <View style={[styles.alertIconContainer, { backgroundColor: `${getAlertColor(alert.type)}20` }]}>
                  <Ionicons 
                    name={getAlertIcon(alert.type)} 
                    size={20} 
                    color={getAlertColor(alert.type)} 
                  />
                </View>
                <View style={styles.alertCardContent}>
                  <View style={styles.alertCardHeaderRow}>
                    <Text style={styles.alertCardTitle}>{alert.title}</Text>
                    {!alert.read && <View style={styles.unreadDot} />}
                  </View>
                  <Text style={styles.alertCardMessage}>{alert.message}</Text>
                  <View style={styles.alertCardRow}>
                    <Ionicons name="time-outline" size={12} color="#71717a" />
                    <Text style={styles.alertCardTimestamp}>{alert.timestamp}</Text>
                  </View>
                </View>
              </View>
            </TouchableOpacity>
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
  markAllReadButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    alignSelf: 'flex-end',
  },
  markAllReadText: {
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 20,
    color: '#14b8a6',
    fontFamily: 'Inter',
  },
  divider: {
    height: 1,
    backgroundColor: '#c6c6c8',
    marginBottom: 24,
  },
  alertsList: {
    gap: 12,
  },
  alertCard: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e4e4e7',
    borderRadius: 8,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  alertCardUnread: {
    borderLeftWidth: 4,
    borderLeftColor: '#14b8a6',
  },
  alertCardHeader: {
    flexDirection: 'row',
    gap: 12,
  },
  alertIconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  alertCardContent: {
    flex: 1,
    gap: 4,
  },
  alertCardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  alertCardTitle: {
    fontSize: 16,
    fontWeight: '600',
    lineHeight: 24,
    color: '#09090b',
    fontFamily: 'Inter',
    flex: 1,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#14b8a6',
  },
  alertCardMessage: {
    fontSize: 14,
    fontWeight: '400',
    lineHeight: 20,
    color: '#71717a',
    fontFamily: 'Inter',
  },
  alertCardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
  },
  alertCardTimestamp: {
    fontSize: 12,
    fontWeight: '400',
    lineHeight: 16,
    color: '#71717a',
    fontFamily: 'Inter',
  },
});
