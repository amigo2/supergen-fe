import { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, FlatList, ScrollView, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppSelector } from '../../src/hooks/useAppSelector';
import { useAppDispatch } from '../../src/hooks/useAppDispatch';
import { logout } from '../../src/stores/authSlice';
import { authService } from '../../src/services/authService';
import { useRouter } from 'expo-router';
import { trayService, TrayListResponse } from '../../src/services/trayService';
import { Tray } from '../../src/types/validation';
import { Ionicons } from '@expo/vector-icons';

export default function TraysScreen() {
  const { user, selectedClient } = useAppSelector((state) => state.auth);
  const dispatch = useAppDispatch();
  const router = useRouter();
  const [trays, setTrays] = useState<Tray[]>([]);
  const [filteredTrays, setFilteredTrays] = useState<Tray[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Fetch trays on mount
  useEffect(() => {
    loadTrays();
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, [selectedClient]);

  // Filter trays based on search term
  useEffect(() => {
    if (!searchTerm.trim()) {
      setFilteredTrays(trays);
    } else {
      const filtered = trays.filter(tray =>
        tray.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        tray.type?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        tray.manufacturer?.toLowerCase().includes(searchTerm.toLowerCase())
      );
      setFilteredTrays(filtered);
    }
  }, [searchTerm, trays]);

  const loadTrays = async () => {
    if (!selectedClient) return;
    
    setIsLoading(true);
    try {
      // Cancel previous request
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      abortControllerRef.current = new AbortController();
      
      const tokens = await authService.getStoredTokens();
      const response: TrayListResponse = await trayService.listTrays(
        selectedClient,
        tokens?.idToken,
        abortControllerRef.current.signal
      );
      
      setTrays(response.trays || []);
      setFilteredTrays(response.trays || []);
    } catch (error: any) {
      if (error.name === 'AbortError') {
        return; // Ignore abort errors
      }
      console.error('Failed to load trays:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogout = async () => {
    await authService.logout();
    dispatch(logout());
    router.replace('/client-selection');
  };

  const handleImageButton = () => {
    router.push('/spot-check/tray-selection');
  };

  const handleBarcodeButton = () => {
    // TODO: Implement barcode scanning
    console.log('Barcode scanning not yet implemented');
  };

  const handleTrayPress = (tray: Tray) => {
    router.push({
      pathname: '/spot-check/tray-selection',
      params: { trayId: tray.id },
    });
  };

  const renderTrayCard = ({ item: tray }: { item: Tray }) => {
    const levelsCount = tray.levels ? Object.keys(tray.levels).length : 0;
    
    return (
      <TouchableOpacity
        style={styles.trayCard}
        onPress={() => handleTrayPress(tray)}
        activeOpacity={0.7}
      >
        <View style={styles.trayCardHeader}>
          <View style={styles.trayCardHeaderContent}>
            <Text style={styles.trayCardTitle}>{tray.name}</Text>
          </View>
          <TouchableOpacity style={styles.trayCardArrowButton}>
            <Ionicons name="chevron-forward" size={16} color="#18181b" />
          </TouchableOpacity>
        </View>
        <View style={styles.trayCardContent}>
          <View style={styles.trayCardRow}>
            <Text style={styles.trayCardText} numberOfLines={1}>
              {tray.type || tray.id}
            </Text>
            <Text style={[styles.trayCardText, styles.trayCardTextRight]} numberOfLines={1}>
              {tray.manufacturer || ''}
            </Text>
          </View>
          <View style={styles.trayCardRow}>
            <Text style={styles.trayCardText}>
              Levels: {levelsCount}
            </Text>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  const renderEmptyState = () => (
    <View style={styles.emptyStateContainer}>
      <Text style={styles.emptyStateText}>No trays available</Text>
    </View>
  );

  const userName = user?.email?.split('@')[0] || 'User';
  const clientName = selectedClient?.toUpperCase() || '';

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView 
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {/* User Info Header */}
        <View style={styles.userInfoContainer}>
          <Text style={styles.greeting}>Hello {userName}</Text>
          <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
            <Ionicons name="log-out-outline" size={16} color="#18181b" />
          </TouchableOpacity>
        </View>

        {/* Select Tray Section */}
        <View style={styles.selectTrayContainer}>
          <View style={styles.selectTrayHeader}>
            <Text style={styles.selectTrayTitle}>Select tray</Text>
            <Text style={styles.selectTraySubtitle}>{clientName} - Spot Check</Text>
          </View>
          
          {/* Action Buttons */}
          <View style={styles.buttonContainer}>
            <TouchableOpacity 
              style={styles.imageButton}
              onPress={handleImageButton}
            >
              <Ionicons name="camera-outline" size={16} color="#fafafa" />
              <Text style={styles.imageButtonText}>Image</Text>
            </TouchableOpacity>
            <TouchableOpacity 
              style={styles.barcodeButton}
              onPress={handleBarcodeButton}
            >
              <Ionicons name="barcode-outline" size={16} color="#18181b" />
              <Text style={styles.barcodeButtonText}>Barcode</Text>
            </TouchableOpacity>
            <TouchableOpacity 
              style={styles.testValidationButton}
              onPress={() => router.push('/spot-check/test-validation')}
            >
              <Ionicons name="flask-outline" size={16} color="#18181b" />
              <Text style={styles.testValidationButtonText}>🧪 Quick test with image</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Divider */}
        <View style={styles.divider} />

        {/* Search Section */}
        <View style={styles.searchContainer}>
          <View style={styles.searchInputWrapper}>
            <Ionicons name="search-outline" size={16} color="#71717a" style={styles.searchIcon} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search trays"
              placeholderTextColor="#71717a"
              value={searchTerm}
              onChangeText={setSearchTerm}
            />
          </View>

          {/* Available Trays Header */}
          <View style={styles.availableTraysHeader}>
            <Text style={styles.availableTraysTitle}>Available trays</Text>
            <TouchableOpacity 
              style={styles.refreshButton}
              onPress={loadTrays}
              disabled={isLoading}
            >
              <Ionicons name="refresh" size={16} color="#18181b" />
              <Text style={styles.refreshButtonText}>Refresh</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Tray List */}
        {isLoading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="small" color="#14b8a6" />
          </View>
        ) : filteredTrays.length > 0 ? (
          <FlatList
            data={filteredTrays}
            renderItem={renderTrayCard}
            keyExtractor={(item) => item.id}
            scrollEnabled={false}
            contentContainerStyle={styles.trayListContent}
          />
        ) : (
          renderEmptyState()
        )}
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
  userInfoContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 24,
  },
  greeting: {
    fontSize: 18,
    fontWeight: '700',
    lineHeight: 28,
    color: '#18181b',
    fontFamily: 'Inter',
  },
  logoutButton: {
    width: 40,
    height: 40,
    borderRadius: 9999,
    backgroundColor: '#f4f4f5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectTrayContainer: {
    gap: 16,
    marginBottom: 24,
  },
  selectTrayHeader: {
    gap: 8,
  },
  selectTrayTitle: {
    fontSize: 24,
    fontWeight: '700',
    lineHeight: 32,
    color: '#18181b',
    fontFamily: 'Inter',
  },
  selectTraySubtitle: {
    fontSize: 14,
    fontWeight: '400',
    lineHeight: 20,
    color: '#71717a',
    fontFamily: 'Inter',
  },
  buttonContainer: {
    gap: 12,
    marginTop: 16,
  },
  imageButton: {
    backgroundColor: '#14b8a6',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 9999,
    width: '100%',
  },
  imageButtonText: {
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 20,
    color: '#fafafa',
    fontFamily: 'Inter',
  },
  barcodeButton: {
    backgroundColor: '#f4f4f5',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 9999,
    width: '100%',
  },
  barcodeButtonText: {
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 20,
    color: '#18181b',
    fontFamily: 'Inter',
  },
  testValidationButton: {
    backgroundColor: '#f4f4f5',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 9999,
    width: '100%',
  },
  testValidationButtonText: {
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 20,
    color: '#18181b',
    fontFamily: 'Inter',
  },
  divider: {
    height: 1,
    backgroundColor: '#c6c6c8',
    marginVertical: 24,
  },
  searchContainer: {
    gap: 24,
    marginBottom: 24,
  },
  searchInputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e4e4e7',
    borderRadius: 6,
    backgroundColor: '#ffffff',
    height: 40,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  searchIcon: {
    marginRight: 4,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    fontWeight: '400',
    lineHeight: 20,
    color: '#18181b',
    fontFamily: 'Inter',
  },
  availableTraysHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  availableTraysTitle: {
    fontSize: 18,
    fontWeight: '700',
    lineHeight: 28,
    color: '#18181b',
    fontFamily: 'Inter',
  },
  refreshButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#f4f4f5',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 9999,
    minWidth: 116,
  },
  refreshButtonText: {
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 20,
    color: '#18181b',
    fontFamily: 'Inter',
  },
  loadingContainer: {
    paddingVertical: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trayListContent: {
    gap: 12,
  },
  trayCard: {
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
  trayCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
  },
  trayCardHeaderContent: {
    flex: 1,
    gap: 6,
  },
  trayCardTitle: {
    fontSize: 16,
    fontWeight: '600',
    lineHeight: 24,
    color: '#09090b',
    fontFamily: 'Inter',
    letterSpacing: -0.4,
  },
  trayCardArrowButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trayCardContent: {
    borderTopWidth: 1,
    borderTopColor: '#e4e4e7',
    padding: 16,
    gap: 8,
  },
  trayCardRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  trayCardText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '400',
    lineHeight: 20,
    color: '#71717a',
    fontFamily: 'Inter',
  },
  trayCardTextRight: {
    textAlign: 'right',
  },
  emptyStateContainer: {
    paddingVertical: 64,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyStateText: {
    fontSize: 14,
    fontWeight: '400',
    lineHeight: 20,
    color: '#71717a',
    fontFamily: 'Inter',
  },
});
