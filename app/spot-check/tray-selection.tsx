import { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, FlatList, ActivityIndicator, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { useAppDispatch } from '../../src/hooks/useAppDispatch';
import { useAppSelector } from '../../src/hooks/useAppSelector';
import { trayService } from '../../src/services/trayService';
import {
  setLoading,
  setTrays,
  setInstances,
  selectTray,
  selectInstance,
  selectLevel,
  setSearchTerm,
  setError,
} from '../../src/stores/traySlice';
import { Tray, TrayInstance } from '../../src/types/validation';
import LoadingScreen from '../../src/components/LoadingScreen';
import ErrorScreen from '../../src/components/ErrorScreen';

/**
 * Tray Selection Screen
 * Phase 1: Spot Check Workflow
 * 
 * Features:
 * - Search/filter trays
 * - Select tray type
 * - Select tray instance
 * - Select tray level
 */
export default function TraySelectionScreen() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { selectedClient, overrideMode } = useAppSelector((state) => state.auth);
  const {
    trays,
    filteredTrays,
    instances,
    selectedTray,
    selectedInstance,
    selectedLevel,
    isLoading,
    error,
    searchTerm,
  } = useAppSelector((state) => state.tray);

  const [localSearchTerm, setLocalSearchTerm] = useState('');
  const [showInstances, setShowInstances] = useState(false);
  const [showLevels, setShowLevels] = useState(false);

  // Load trays on mount
  useEffect(() => {
    if (selectedClient) {
      loadTrays();
    }
  }, [selectedClient]);

  // Debounce search
  useEffect(() => {
    const timer = setTimeout(() => {
      dispatch(setSearchTerm(localSearchTerm));
    }, 300);
    return () => clearTimeout(timer);
  }, [localSearchTerm]);

  const loadTrays = async () => {
    if (!selectedClient) {
      Alert.alert('Error', 'No client selected');
      return;
    }

    dispatch(setLoading(true));
    dispatch(setError(null));

    try {
      const response = await trayService.listTrays(selectedClient);
      dispatch(setTrays(response.trays || []));
      
      // Load instances if provided
      if (response.instances) {
        Object.entries(response.instances).forEach(([trayId, trayInstances]) => {
          dispatch(setInstances({ trayId, instances: trayInstances }));
        });
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to load trays';
      dispatch(setError(errorMessage));
      console.error('Failed to load trays:', err);
    } finally {
      dispatch(setLoading(false));
    }
  };

  const handleTraySelect = async (tray: Tray) => {
    dispatch(selectTray(tray));
    setShowInstances(true);
    setShowLevels(false);

    // Load instances if not already loaded
    if (!instances[tray.id] && selectedClient) {
      try {
        const trayInstances = await trayService.getTrayInstances(selectedClient, tray.id);
        dispatch(setInstances({ trayId: tray.id, instances: trayInstances }));
      } catch (err) {
        console.error('Failed to load instances:', err);
        // Continue anyway - instances might be empty
      }
    }
  };

  const handleInstanceSelect = (instance: TrayInstance) => {
    dispatch(selectInstance(instance));
    setShowLevels(true);
  };

  const handleLevelSelect = (level: number) => {
    dispatch(selectLevel(level));
  };

  const handleContinue = () => {
    if (!selectedTray) {
      Alert.alert('Error', 'Please select a tray');
      return;
    }

    // Navigate to camera with selected tray info
    router.push({
      pathname: '/spot-check/camera',
      params: {
        trayId: selectedTray.id,
        trayName: selectedTray.name,
        instanceId: selectedInstance?.id || '',
        instanceName: selectedInstance?.instanceName || '',
        level: selectedLevel?.toString() || '',
      },
    });
  };

  if (isLoading && trays.length === 0) {
    return <LoadingScreen message="Loading trays..." />;
  }

  if (error && trays.length === 0) {
    // In override mode, show a helpful message about authentication
    if (overrideMode && (error.includes('Authentication') || error.includes('Token'))) {
      return (
        <View style={styles.container}>
          <View style={styles.errorContainer}>
            <Text style={styles.errorTitle}>Authentication Required</Text>
            <Text style={styles.errorMessage}>
              Tray endpoints require authentication tokens. Override mode bypasses login but some endpoints still need tokens.
            </Text>
            <Text style={styles.errorSubtext}>
              Please log in normally to access tray data, or the backend needs to allow unauthenticated access for override mode.
            </Text>
            <TouchableOpacity
              style={styles.loginButton}
              onPress={() => router.replace('/client-selection')}
            >
              <Text style={styles.loginButtonText}>Go to Login</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.retryButton}
              onPress={loadTrays}
            >
              <Text style={styles.retryButtonText}>Retry</Text>
            </TouchableOpacity>
          </View>
        </View>
      );
    }
    
    return (
      <ErrorScreen
        message={error}
        onRetry={loadTrays}
      />
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Select Tray</Text>
      <Text style={styles.subtitle}>
        {selectedClient ? `${selectedClient.toUpperCase()} - Spot Check` : 'Choose a tray to validate'}
      </Text>

      {/* Search Bar */}
      <View style={styles.searchContainer}>
        <TextInput
          style={styles.searchInput}
          placeholder="Search trays..."
          value={localSearchTerm}
          onChangeText={setLocalSearchTerm}
          autoCapitalize="none"
          autoCorrect={false}
        />
      </View>

      {/* Selection Summary */}
      {(selectedTray || selectedInstance || selectedLevel !== null) && (
        <View style={styles.summaryContainer}>
          {selectedTray && (
            <Text style={styles.summaryText}>
              Tray: <Text style={styles.summaryBold}>{selectedTray.name}</Text>
            </Text>
          )}
          {selectedInstance && (
            <Text style={styles.summaryText}>
              Instance: <Text style={styles.summaryBold}>{selectedInstance.instanceName}</Text>
            </Text>
          )}
          {selectedLevel !== null && (
            <Text style={styles.summaryText}>
              Level: <Text style={styles.summaryBold}>{selectedLevel}</Text>
            </Text>
          )}
        </View>
      )}

      {/* Tray List */}
      {!showInstances && !showLevels && (
        <View style={styles.listContainer}>
          <Text style={styles.sectionTitle}>Available Trays ({filteredTrays.length})</Text>
          <FlatList
            data={filteredTrays}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => (
              <TouchableOpacity
                style={[
                  styles.trayItem,
                  selectedTray?.id === item.id && styles.trayItemSelected,
                ]}
                onPress={() => handleTraySelect(item)}
              >
                <View style={styles.trayItemContent}>
                  <Text style={styles.trayItemName}>{item.name}</Text>
                  <Text style={styles.trayItemType}>{item.type}</Text>
                  {item.manufacturer && (
                    <Text style={styles.trayItemManufacturer}>{item.manufacturer}</Text>
                  )}
                </View>
                <Text style={styles.trayItemArrow}>→</Text>
              </TouchableOpacity>
            )}
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <Text style={styles.emptyText}>
                  {searchTerm ? 'No trays found matching your search' : 'No trays available'}
                </Text>
              </View>
            }
          />
        </View>
      )}

      {/* Instance Selection */}
      {showInstances && selectedTray && (
        <View style={styles.listContainer}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => {
              setShowInstances(false);
              dispatch(selectTray(null));
            }}
          >
            <Text style={styles.backButtonText}>← Back to Trays</Text>
          </TouchableOpacity>
          <Text style={styles.sectionTitle}>Select Instance</Text>
          <FlatList
            data={instances[selectedTray.id] || []}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => (
              <TouchableOpacity
                style={[
                  styles.trayItem,
                  selectedInstance?.id === item.id && styles.trayItemSelected,
                ]}
                onPress={() => handleInstanceSelect(item)}
              >
                <View style={styles.trayItemContent}>
                  <Text style={styles.trayItemName}>{item.instanceName}</Text>
                  {item.level !== undefined && (
                    <Text style={styles.trayItemType}>Level: {item.level}</Text>
                  )}
                </View>
                <Text style={styles.trayItemArrow}>→</Text>
              </TouchableOpacity>
            )}
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <Text style={styles.emptyText}>No instances available</Text>
                <Text style={styles.emptySubtext}>You can continue without selecting an instance</Text>
              </View>
            }
          />
        </View>
      )}

      {/* Level Selection */}
      {showLevels && selectedTray && (
        <View style={styles.listContainer}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => {
              setShowLevels(false);
              dispatch(selectLevel(null));
            }}
          >
            <Text style={styles.backButtonText}>← Back to Instances</Text>
          </TouchableOpacity>
          <Text style={styles.sectionTitle}>Select Level</Text>
          <View style={styles.levelContainer}>
            {[1, 2, 3, 4, 5, 6].map((level) => (
              <TouchableOpacity
                key={level}
                style={[
                  styles.levelButton,
                  selectedLevel === level && styles.levelButtonSelected,
                ]}
                onPress={() => handleLevelSelect(level)}
              >
                <Text
                  style={[
                    styles.levelButtonText,
                    selectedLevel === level && styles.levelButtonTextSelected,
                  ]}
                >
                  Level {level}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      )}

      {/* Continue Button */}
      {selectedTray && (
        <TouchableOpacity
          style={styles.continueButton}
          onPress={handleContinue}
        >
          <Text style={styles.continueButtonText}>Continue to Camera</Text>
        </TouchableOpacity>
      )}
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
    marginBottom: 20,
  },
  searchContainer: {
    marginBottom: 16,
  },
  searchInput: {
    backgroundColor: '#f5f5f5',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    fontSize: 16,
  },
  summaryContainer: {
    backgroundColor: '#e3f2fd',
    padding: 12,
    borderRadius: 8,
    marginBottom: 16,
  },
  summaryText: {
    fontSize: 14,
    color: '#666',
    marginBottom: 4,
  },
  summaryBold: {
    fontWeight: '600',
    color: '#1976d2',
  },
  listContainer: {
    flex: 1,
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 12,
    color: '#333',
  },
  trayItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#f9f9f9',
    padding: 16,
    borderRadius: 8,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  trayItemSelected: {
    backgroundColor: '#e3f2fd',
    borderColor: '#1976d2',
    borderWidth: 2,
  },
  trayItemContent: {
    flex: 1,
  },
  trayItemName: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 4,
    color: '#333',
  },
  trayItemType: {
    fontSize: 14,
    color: '#666',
    marginBottom: 2,
  },
  trayItemManufacturer: {
    fontSize: 12,
    color: '#999',
  },
  trayItemArrow: {
    fontSize: 20,
    color: '#666',
    marginLeft: 12,
  },
  levelContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  levelButton: {
    backgroundColor: '#f5f5f5',
    paddingVertical: 16,
    paddingHorizontal: 24,
    borderRadius: 8,
    minWidth: 100,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  levelButtonSelected: {
    backgroundColor: '#1976d2',
    borderColor: '#1976d2',
  },
  levelButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
  },
  levelButtonTextSelected: {
    color: '#fff',
  },
  emptyContainer: {
    padding: 32,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 16,
    color: '#999',
    textAlign: 'center',
    marginBottom: 8,
  },
  emptySubtext: {
    fontSize: 14,
    color: '#bbb',
    textAlign: 'center',
  },
  backButton: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    marginBottom: 16,
  },
  backButtonText: {
    fontSize: 16,
    color: '#007AFF',
    fontWeight: '600',
  },
  continueButton: {
    backgroundColor: '#007AFF',
    paddingVertical: 16,
    paddingHorizontal: 32,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 16,
    marginBottom: 20,
  },
  continueButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  errorTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 16,
    color: '#d32f2f',
  },
  errorMessage: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
    marginBottom: 12,
    lineHeight: 24,
  },
  errorSubtext: {
    fontSize: 14,
    color: '#999',
    textAlign: 'center',
    marginBottom: 24,
    lineHeight: 20,
  },
  loginButton: {
    backgroundColor: '#007AFF',
    paddingVertical: 16,
    paddingHorizontal: 32,
    borderRadius: 8,
    alignItems: 'center',
    marginBottom: 12,
    minWidth: 200,
  },
  loginButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
  },
  retryButton: {
    paddingVertical: 12,
    paddingHorizontal: 24,
  },
  retryButtonText: {
    color: '#007AFF',
    fontSize: 16,
  },
});
