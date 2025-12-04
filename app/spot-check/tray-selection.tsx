import { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, FlatList, ActivityIndicator, Alert, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useAppDispatch } from '../../src/hooks/useAppDispatch';
import { useAppSelector } from '../../src/hooks/useAppSelector';
import { trayService, TrayListResponse } from '../../src/services/trayService';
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
import { logout, loginSuccess } from '../../src/stores/authSlice';
import { authService } from '../../src/services/authService';
import { Tray, TrayInstance } from '../../src/types/validation';
import LoadingScreen from '../../src/components/LoadingScreen';
import ErrorScreen from '../../src/components/ErrorScreen';
import AuthStatusBanner from '../../src/components/AuthStatusBanner';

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
  const { selectedClient, isAuthenticated, user, overrideMode } = useAppSelector((state) => state.auth);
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

  // Ensure user is authenticated and has selected a client
  // Check stored tokens FIRST (more reliable than Redux state immediately after redirect)
  useEffect(() => {
    let mounted = true;
    let redirectTimeout: NodeJS.Timeout | null = null;
    
    const checkAuth = async () => {
      // IMPORTANT: Wait longer when coming from auth redirect to ensure tokens are stored
      console.log('🔵 [TraySelection] Starting auth check...', {
        overrideMode,
        selectedClient,
        isAuthenticated,
        hasUser: !!user,
      });
      
      // Wait a bit before checking (gives time for tokens to be stored after redirect)
      console.log('⏳ [TraySelection] Waiting 500ms before checking auth (allowing token storage to complete)...');
      await new Promise(resolve => setTimeout(resolve, 500));
      
      // Check if override mode is enabled (bypasses auth check)
      if (overrideMode && selectedClient) {
        console.log('✅ [TraySelection] Override mode enabled, skipping auth check', {
          client: selectedClient,
        });
        return;
      }
      
      // FIRST: Check stored tokens (most reliable source of truth)
      let stored = null;
      try {
        // Try multiple times to ensure we catch tokens if they were just stored
        for (let attempt = 1; attempt <= 3; attempt++) {
          stored = await authService.getStoredTokens();
          console.log(`🔵 [TraySelection] Token check attempt ${attempt}:`, {
            hasStored: !!stored,
            hasUser: !!stored?.user,
            hasClient: !!stored?.client,
            hasTokens: !!stored?.tokens,
            hasAccessToken: !!stored?.tokens?.accessToken,
            storedClient: stored?.client,
            storedUserEmail: stored?.user?.email,
          });
          
          if (stored && stored.user && stored.client && stored.tokens && stored.tokens.accessToken) {
            console.log(`✅ [TraySelection] Found tokens on attempt ${attempt}`);
            break;
          }
          
          // Wait a bit before retrying
          if (attempt < 3) {
            await new Promise(resolve => setTimeout(resolve, 200));
          }
        }
        
        if (stored && stored.user && stored.client && stored.tokens && stored.tokens.accessToken) {
          console.log('✅ [TraySelection] Found valid stored tokens!', {
            userEmail: stored.user.email,
            client: stored.client,
            tokenLength: stored.tokens.accessToken.length,
          });
          
          // If we have valid stored tokens, we're authenticated
          // Restore Redux state if needed
          if (!isAuthenticated || !user || selectedClient !== stored.client) {
            console.log('🔵 [TraySelection] Restoring Redux state from stored tokens...');
            dispatch(loginSuccess({ user: stored.user, tokens: stored.tokens }));
            // Small delay to let Redux update
            await new Promise(resolve => setTimeout(resolve, 100));
          }
          
          // We have stored tokens, so we're authenticated - don't redirect
          console.log('✅ [TraySelection] Authentication verified via stored tokens - STAYING ON PAGE');
          return;
        } else {
          console.warn('⚠️ [TraySelection] Stored tokens incomplete:', {
            hasStored: !!stored,
            hasUser: !!stored?.user,
            hasClient: !!stored?.client,
            hasTokens: !!stored?.tokens,
            hasAccessToken: !!stored?.tokens?.accessToken,
          });
        }
      } catch (error) {
        console.error('🔴 [TraySelection] Error checking stored tokens:', error);
      }
      
      // SECOND: Check Redux state (with a delay to allow state to propagate)
      console.log('🔵 [TraySelection] Checking Redux state...');
      await new Promise(resolve => setTimeout(resolve, 300));
      
      // Re-check stored tokens one more time after delay
      if (!stored || !stored.tokens || !stored.tokens.accessToken) {
        try {
          stored = await authService.getStoredTokens();
          console.log('🔵 [TraySelection] Final token check after delay:', {
            hasStored: !!stored,
            hasAccessToken: !!stored?.tokens?.accessToken,
            hasUser: !!stored?.user,
            hasClient: !!stored?.client,
            client: stored?.client,
          });
        } catch (error) {
          console.error('🔴 [TraySelection] Error re-checking stored tokens:', error);
        }
      }
      
      // Final check: if we have Redux auth state OR stored tokens, we're good
      const hasReduxAuth = isAuthenticated && user && selectedClient;
      const hasStoredAuth = stored && stored.user && stored.client && stored.tokens?.accessToken;
      
      if (hasReduxAuth || hasStoredAuth) {
        console.log('✅ [TraySelection] Authentication verified - STAYING ON PAGE', {
          viaRedux: hasReduxAuth,
          viaStored: hasStoredAuth,
          userEmail: user?.email || stored?.user?.email,
          client: selectedClient || stored?.client,
        });
        return;
      }
      
      // If we get here, we have neither stored tokens nor Redux auth state
      console.error('🔴 [TraySelection] NOT AUTHENTICATED - Redirecting to client-selection', {
        isAuthenticated,
        hasUser: !!user,
        selectedClient,
        hasStoredTokens: !!stored,
        storedDetails: stored ? {
          hasUser: !!stored.user,
          hasClient: !!stored.client,
          hasTokens: !!stored.tokens,
          hasAccessToken: !!stored.tokens?.accessToken,
        } : null,
      });
      
      // Only redirect if component is still mounted
      if (mounted) {
        redirectTimeout = setTimeout(() => {
          if (mounted) {
            router.replace('/client-selection');
          }
        }, 100);
      }
    };
    
    checkAuth();
    
    return () => {
      mounted = false;
      if (redirectTimeout) {
        clearTimeout(redirectTimeout);
      }
    };
  }, [isAuthenticated, user, selectedClient, overrideMode, router, dispatch]);

  // Load trays on mount (skip API calls in override mode since we don't have tokens)
  useEffect(() => {
    if (selectedClient && isAuthenticated && !overrideMode) {
      // Only load if search term is empty (to avoid double loading)
      if (!localSearchTerm || localSearchTerm.trim() === '') {
        loadTrays();
      }
    } else if (overrideMode && selectedClient) {
      // In override mode, show empty state (no API calls)
      console.log('🔵 [TraySelection] Override mode: Skipping API call (no tokens available)');
      dispatch(setTrays([]));
      dispatch(setLoading(false));
    }
  }, [selectedClient, isAuthenticated, overrideMode, dispatch]);

  // Debounce search and trigger API call
  useEffect(() => {
    const timer = setTimeout(() => {
      dispatch(setSearchTerm(localSearchTerm));
      // Trigger API call when search term changes
      if (selectedClient && isAuthenticated && !overrideMode) {
        loadTrays(localSearchTerm);
      }
    }, 500); // Increased debounce for API calls
    return () => clearTimeout(timer);
  }, [localSearchTerm, selectedClient, isAuthenticated, overrideMode]);

  const loadTrays = async (searchTerm?: string | unknown) => {
    if (!selectedClient) {
      Alert.alert('Error', 'No client selected');
      return;
    }

    dispatch(setLoading(true));
    dispatch(setError(null));

    // Handle case where searchTerm might be an event object (from onPress handlers)
    // Declare outside try/catch so it's available in catch block
    const searchTermStr = typeof searchTerm === 'string' ? searchTerm : undefined;

    try {
      let response: TrayListResponse;
      
      // Get id_token for Lambda/API Gateway authentication (if available)
      let idToken: string | undefined;
      try {
        const stored = await authService.getStoredTokens();
        idToken = stored?.tokens?.idToken;
      } catch (err) {
        console.warn('⚠️ [TraySelection] Could not get id_token:', err);
      }
      
      if (searchTermStr && searchTermStr.trim()) {
        // Use search API when search term is provided
        console.log(`🔵 [TraySelection] Searching trays for client: ${selectedClient}, term: ${searchTermStr}`);
        response = await trayService.searchTrays(selectedClient, searchTermStr.trim(), idToken);
      } else {
        // Use list API when no search term
        console.log(`🔵 [TraySelection] Loading trays for client: ${selectedClient}`);
        response = await trayService.listTrays(selectedClient, idToken);
      }
      
      // Limit trays to first 100 to prevent performance issues
      const maxTrays = 100;
      const limitedTrays = (response.trays || []).slice(0, maxTrays);
      
      console.log(`✅ [TraySelection] Trays loaded:`, {
        trayCount: response.trays?.length || 0,
        limitedCount: limitedTrays.length,
        hasInstances: !!response.instances,
        searchTerm: searchTermStr || 'none',
      });
      
      dispatch(setTrays(limitedTrays));
      
      // Load instances if provided
      if (response.instances) {
        Object.entries(response.instances).forEach(([trayId, trayInstances]) => {
          dispatch(setInstances({ trayId, instances: trayInstances }));
        });
      }

      // Show success message if trays were loaded
      if (response.trays && response.trays.length > 0) {
        console.log(`✅ [TraySelection] Successfully loaded ${response.trays.length} trays`);
      } else {
        console.warn(`⚠️ [TraySelection] API returned empty tray list`);
      }
    } catch (err: any) {
      const errorMessage = err?.message || 'Failed to load trays';
      const statusCode = err?.status;
      
      console.error('🔴 [TraySelection] Failed to load trays:', {
        error: errorMessage,
        statusCode,
        client: selectedClient,
        searchTerm: searchTermStr || 'none',
        errorDetails: err,
      });
      
      // Provide more detailed error messages
      let detailedMessage = errorMessage;
      if (statusCode === 401) {
        detailedMessage = 'Authentication failed. Please check your token.';
      } else if (statusCode === 404) {
        detailedMessage = 'Tray endpoint not found. Backend may not be deployed yet.';
      } else if (statusCode === 500) {
        detailedMessage = 'Backend server error. Check backend logs.';
      } else if (statusCode === 0 || errorMessage.includes('network') || errorMessage.includes('fetch')) {
        detailedMessage = 'Cannot connect to backend API. Is the backend running?';
      }
      
      dispatch(setError(detailedMessage));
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

  const performLogout = async () => {
    try {
      console.log('🔵 [TraySelection] Starting logout...');
      
      // Clear tokens from storage
      await authService.logout();
      console.log('✅ [TraySelection] Tokens cleared from storage');
      
      // Clear Redux state
      dispatch(logout());
      console.log('✅ [TraySelection] Redux state cleared');
      
      // Clear sessionStorage (for oauth_client if it exists)
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        sessionStorage.removeItem('oauth_client');
        sessionStorage.removeItem('pkce_verifier');
        sessionStorage.removeItem('oauth_state');
        sessionStorage.removeItem('oauth_nonce');
        console.log('✅ [TraySelection] SessionStorage cleared');
      }
      
      // Navigate to client selection
      console.log('🔵 [TraySelection] Redirecting to client-selection...');
      // Use push instead of replace on mobile for better navigation
      if (Platform.OS === 'web') {
        router.replace('/client-selection');
      } else {
        router.push('/client-selection');
      }
    } catch (error) {
      console.error('🔴 [TraySelection] Logout error:', error);
      const errorMsg = `Failed to logout: ${error instanceof Error ? error.message : 'Unknown error'}`;
      
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.alert(errorMsg);
      } else {
        Alert.alert('Error', errorMsg);
      }
    }
  };

  const handleLogout = () => {
    // Logout immediately without confirmation
    performLogout();
  };

  if (isLoading && trays.length === 0) {
    return <LoadingScreen message="Loading trays..." />;
  }

  if (error && trays.length === 0) {
    return (
      <ErrorScreen
        message={error}
        onRetry={() => loadTrays()}
      />
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Header with title and logout button */}
      <View style={styles.header}>
        <View style={styles.headerTitleContainer}>
          <Text style={styles.title}>Select Tray</Text>
          <Text style={styles.subtitle}>
            {selectedClient ? `${selectedClient.toUpperCase()} - Spot Check` : 'Choose a tray to validate'}
          </Text>
        </View>
        <TouchableOpacity
          style={styles.logoutButton}
          onPress={handleLogout}
        >
          <Text style={styles.logoutButtonText}>Logout</Text>
        </TouchableOpacity>
      </View>

      {/* Authentication Status Banner */}
      <View style={styles.contentPadding}>
        <AuthStatusBanner />
      </View>

      {/* Test Text */}
      <View style={[styles.testContainer, styles.contentPadding]}>
        <Text style={styles.testText}>Test with: 6541-8-005;6541-8-105</Text>
      </View>

      {/* Search Bar */}
      <View style={[styles.searchContainer, styles.contentPadding]}>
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
        <View style={[styles.summaryContainer, styles.contentPadding]}>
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
        <View style={[styles.listContainer, styles.contentPadding]}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Available Trays ({filteredTrays.length})</Text>
            {isLoading && (
              <View style={styles.loadingIndicator}>
                <ActivityIndicator size="small" color="#9333EA" />
                <Text style={styles.loadingText}>Loading...</Text>
              </View>
            )}
            {!isLoading && trays.length > 0 && (
              <TouchableOpacity
                style={styles.refreshButton}
                onPress={() => loadTrays()}
              >
                <Text style={styles.refreshButtonText}>↻ Refresh</Text>
              </TouchableOpacity>
            )}
          </View>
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
                {isLoading ? (
                  <View style={styles.loadingContainer}>
                    <ActivityIndicator size="large" color="#9333EA" />
                    <Text style={styles.loadingText}>Loading trays...</Text>
                  </View>
                ) : (
                  <>
                    <Text style={styles.emptyText}>
                      {searchTerm 
                        ? 'No trays found matching your search' 
                        : error
                        ? `Error: ${error}`
                        : 'No trays available'}
                    </Text>
                    {error && (
                      <TouchableOpacity
                        style={styles.retryButtonInline}
                        onPress={loadTrays}
                      >
                        <Text style={styles.retryButtonTextInline}>Retry</Text>
                      </TouchableOpacity>
                    )}
                  </>
                )}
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
        <View style={styles.contentPadding}>
          <TouchableOpacity
            style={styles.continueButton}
            onPress={handleContinue}
          >
            <Text style={styles.continueButtonText}>Continue to Camera</Text>
          </TouchableOpacity>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  contentPadding: {
    paddingHorizontal: 20,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 20,
  },
  headerTitleContainer: {
    flex: 1,
  },
  title: {
    fontSize: 32,
    fontWeight: 'bold',
    marginBottom: 8,
    color: '#9333EA',
  },
  subtitle: {
    fontSize: 16,
    color: '#666',
    fontWeight: '500',
  },
  logoutButton: {
    backgroundColor: '#EC4899',
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 8,
    marginLeft: 16,
    shadowColor: '#EC4899',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 4,
  },
  logoutButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
  },
  testContainer: {
    marginBottom: 12,
    paddingHorizontal: 4,
  },
  testText: {
    fontSize: 14,
    color: '#9333EA',
    fontWeight: '600',
    textAlign: 'left',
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
    fontWeight: '700',
    color: '#9333EA',
  },
  listContainer: {
    flex: 1,
    marginBottom: 16,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
    flex: 1,
  },
  loadingIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  loadingText: {
    fontSize: 14,
    color: '#9333EA',
    fontWeight: '600',
  },
  refreshButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: '#F3E8FF',
    borderRadius: 8,
  },
  refreshButtonText: {
    color: '#9333EA',
    fontSize: 14,
    fontWeight: '700',
  },
  loadingContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#9333EA',
    fontWeight: '600',
  },
  retryButtonInline: {
    marginTop: 12,
    paddingVertical: 10,
    paddingHorizontal: 20,
    backgroundColor: '#9333EA',
    borderRadius: 8,
    alignSelf: 'center',
  },
  retryButtonTextInline: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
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
    backgroundColor: '#F3E8FF',
    borderColor: '#9333EA',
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
    backgroundColor: '#9333EA',
    borderColor: '#9333EA',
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
    color: '#9333EA',
    fontWeight: '700',
  },
  continueButton: {
    backgroundColor: '#9333EA',
    paddingVertical: 18,
    paddingHorizontal: 32,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 16,
    marginBottom: 20,
    shadowColor: '#9333EA',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  continueButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: 0.5,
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
