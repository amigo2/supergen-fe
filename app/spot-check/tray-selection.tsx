import { useState, useEffect, useRef } from 'react';
import * as React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, FlatList, ActivityIndicator, Alert, Platform, Image, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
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
  clearSelection,
} from '../../src/stores/traySlice';
import { logout, loginSuccess } from '../../src/stores/authSlice';
import { authService } from '../../src/services/authService';
import { Tray, TrayInstance } from '../../src/types/validation';
import LoadingScreen from '../../src/components/LoadingScreen';
import ErrorScreen from '../../src/components/ErrorScreen';
import PolygonOverlay from '../../src/components/PolygonOverlay';
import { APP_CONFIG } from '../../src/utils/config';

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
  const params = useLocalSearchParams();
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
  const [levelImageUrls, setLevelImageUrls] = useState<Record<string, string>>({});
  const [loadingImages, setLoadingImages] = useState<Record<string, boolean>>({});
  const [levelImageDimensions, setLevelImageDimensions] = useState<Record<string, { width: number; height: number }>>({});

  // AbortController to cancel previous tray loading requests
  const abortControllerRef = useRef<AbortController | null>(null);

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

  // Reload trays when showInstances becomes false (user navigated back from instances)
  // Note: This effect is mainly for automatic reloads, manual back buttons handle their own reloads
  useEffect(() => {
    if (!showInstances && !showLevels && selectedClient && isAuthenticated && !overrideMode) {
      // Only reload if we just came back from instances/levels view and there's no search term
      // (If there's a search term, the search useEffect will handle it)
      if (!localSearchTerm && !searchTerm) {
        console.log('🔵 [TraySelection] Back to tray list, reloading all trays...');
        loadTrays();
      }
    }
  }, [showInstances, showLevels, selectedClient, isAuthenticated, overrideMode, localSearchTerm, searchTerm]);

  // Cleanup: Cancel any pending requests when component unmounts
  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        console.log('🛑 [TraySelection] Component unmounting, cancelling pending request');
        abortControllerRef.current.abort();
      }
    };
  }, []);

  // Fetch missing image URLs when levels are shown
  useEffect(() => {
    if (showLevels && selectedTray && selectedClient && isAuthenticated && !overrideMode) {
      const fetchMissingImages = async () => {
        const levelKeys = selectedTray.levels ? Object.keys(selectedTray.levels).filter(k => k.match(/^\d+$/)) : [];
        const missingLevels = levelKeys.filter(key => !levelImageUrls[key] && !loadingImages[key]);

        if (missingLevels.length > 0) {
          console.log(`🔵 [TraySelection] Fetching ${missingLevels.length} missing image URLs...`);
          const newImageUrls: Record<string, string> = { ...levelImageUrls };

          for (const levelKey of missingLevels) {
            try {
              setLoadingImages(prev => ({ ...prev, [levelKey]: true }));
              const token = (await authService.getStoredTokens())?.tokens?.accessToken;
              const response = await fetch(
                `${APP_CONFIG.apiBaseUrl}/api/v2/images/tray/${selectedTray.id}/level/${levelKey}?expiration=3600`,
                {
                  headers: {
                    'Authorization': `Bearer ${token || ''}`,
                    'Content-Type': 'application/json',
                  },
                }
              );

              if (response.ok) {
                const data = await response.json();
                if (data.url) {
                  newImageUrls[levelKey] = data.url;
                  console.log(`✅ [TraySelection] Fetched image URL for level ${levelKey}`);
                }
              }
            } catch (err) {
              console.warn(`⚠️ [TraySelection] Error fetching image for level ${levelKey}:`, err);
            } finally {
              setLoadingImages(prev => ({ ...prev, [levelKey]: false }));
            }
          }

          if (Object.keys(newImageUrls).length > Object.keys(levelImageUrls).length) {
            setLevelImageUrls(newImageUrls);
          }
        }
      };

      fetchMissingImages();
    }
  }, [showLevels, selectedTray?.id, levelImageUrls, loadingImages, selectedClient, isAuthenticated, overrideMode]);

  // Handle barcode from scanner
  useEffect(() => {
    if (params.barcode && typeof params.barcode === 'string' && selectedClient && isAuthenticated && !overrideMode) {
      const barcodeValue = params.barcode.trim();
      console.log('📷 [TraySelection] Barcode received:', barcodeValue);

      // Set the search term and trigger search
      setLocalSearchTerm(barcodeValue);
      dispatch(setSearchTerm(barcodeValue));

      // Search for the tray
      loadTrays(barcodeValue).then(() => {
        // After search completes, try to auto-select the tray if found
        setTimeout(() => {
          // Use filteredTrays from Redux state (updated after search)
          const currentTrays = filteredTrays.length > 0 ? filteredTrays : trays;

          // Prioritize exact matches first, then partial matches
          // This ensures we select the correct tray when multiple match
          const barcodeLower = barcodeValue.toLowerCase();
          const foundTray = currentTrays.find(t => {
            const tIdLower = t.id.toLowerCase();
            // Exact ID match gets highest priority
            return tIdLower === barcodeLower;
          }) || currentTrays.find(t => {
            const tIdLower = t.id.toLowerCase();
            // ID starts with barcode (e.g., "6541-8-005;6541-8-105" starts with "6541-8-005")
            return tIdLower.startsWith(barcodeLower);
          }) || currentTrays.find(t => {
            // ID contains barcode (fallback)
            return t.id.toLowerCase().includes(barcodeLower);
          }) || currentTrays.find(t => {
            // Name contains barcode (last resort)
            return t.name?.toLowerCase().includes(barcodeLower);
          });

          if (foundTray && !selectedTray) {
            console.log('✅ [TraySelection] Auto-selecting tray from barcode:', {
              barcode: barcodeValue,
              selectedTrayId: foundTray.id,
              selectedTrayName: foundTray.name,
              matchType: foundTray.id.toLowerCase() === barcodeLower ? 'exact' : 'partial',
            });
            handleTraySelect(foundTray);
          } else if (!foundTray) {
            console.log('⚠️ [TraySelection] No matching tray found for barcode:', barcodeValue);
          }
        }, 500);
      });

      // Clear the barcode param to avoid re-triggering
      router.setParams({ barcode: undefined });
    }
  }, [params.barcode, selectedClient, isAuthenticated, overrideMode]);

  // Debounce search and trigger API call
  useEffect(() => {
    const timer = setTimeout(() => {
      dispatch(setSearchTerm(localSearchTerm));
      // Only trigger API call if there's a search term (empty search is handled by the other useEffect)
      if (selectedClient && isAuthenticated && !overrideMode && localSearchTerm && localSearchTerm.trim()) {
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

    // Cancel any previous request
    if (abortControllerRef.current) {
      console.log('🛑 [TraySelection] Cancelling previous tray load request');
      abortControllerRef.current.abort();
    }

    // Create new AbortController for this request
    const abortController = new AbortController();
    abortControllerRef.current = abortController;

    dispatch(setLoading(true));
    dispatch(setError(null));

    // Handle case where searchTerm might be an event object (from onPress handlers)
    // Declare outside try/catch so it's available in catch block
    const searchTermStr = typeof searchTerm === 'string' ? searchTerm : undefined;

    try {
      // Check token expiration before making API call
      const stored = await authService.getStoredTokens();
      if (!stored || !stored.tokens) {
        console.warn('⚠️ [TraySelection] No stored tokens found');
        dispatch(setError('Please log in again. Your session has expired.'));
        Alert.alert(
          'Session Expired',
          'Your session has expired. Please log in again.',
          [
            {
              text: 'OK',
              onPress: () => {
                dispatch(logout());
                router.push('/client-selection');
              },
            },
          ]
        );
        return;
      }

      // Check if tokens are expired
      if (Date.now() >= stored.tokens.expiresAt) {
        console.warn('⚠️ [TraySelection] Tokens expired');
        dispatch(setError('Your session has expired. Please log in again.'));
        Alert.alert(
          'Session Expired',
          'Your session has expired. Please log in again.',
          [
            {
              text: 'OK',
              onPress: () => {
                dispatch(logout());
                router.push('/client-selection');
              },
            },
          ]
        );
        return;
      }

      let response: TrayListResponse;

      // Get id_token for Lambda/API Gateway authentication (if available)
      const idToken = stored.tokens.idToken;

      // Check if request was aborted before making API call
      if (abortController.signal.aborted) {
        console.log('🛑 [TraySelection] Request was aborted before API call');
        return;
      }

      if (searchTermStr && searchTermStr.trim()) {
        // Use search API when search term is provided
        console.log(`🔵 [TraySelection] Searching trays for client: ${selectedClient}, term: ${searchTermStr}`);
        response = await trayService.searchTrays(selectedClient, searchTermStr.trim(), idToken, abortController.signal);
      } else {
        // Use list API when no search term
        console.log(`🔵 [TraySelection] Loading trays for client: ${selectedClient}`);
        response = await trayService.listTrays(selectedClient, idToken, abortController.signal);
      }

      // Check if request was aborted after API call
      if (abortController.signal.aborted) {
        console.log('🛑 [TraySelection] Request was aborted after API call');
        return;
      }

      // Limit trays to first 20 to prevent performance issues
      let limitedTrays = (response.trays || []).slice(0, 20);

      // If there's a search term, prioritize exact matches
      if (searchTermStr && searchTermStr.trim()) {
        const searchTermLower = searchTermStr.trim().toLowerCase();
        // Sort: exact ID matches first, then name matches, then partial matches
        limitedTrays = limitedTrays.sort((a, b) => {
          const aIdLower = a.id.toLowerCase();
          const bIdLower = b.id.toLowerCase();
          const aNameLower = (a.name || '').toLowerCase();
          const bNameLower = (b.name || '').toLowerCase();

          // Exact ID match gets highest priority
          if (aIdLower === searchTermLower && bIdLower !== searchTermLower) return -1;
          if (bIdLower === searchTermLower && aIdLower !== searchTermLower) return 1;

          // ID starts with search term gets second priority
          if (aIdLower.startsWith(searchTermLower) && !bIdLower.startsWith(searchTermLower)) return -1;
          if (bIdLower.startsWith(searchTermLower) && !aIdLower.startsWith(searchTermLower)) return 1;

          // Name exact match gets third priority
          if (aNameLower === searchTermLower && bNameLower !== searchTermLower) return -1;
          if (bNameLower === searchTermLower && aNameLower !== searchTermLower) return 1;

          // Otherwise maintain original order
          return 0;
        });
      }

      console.log(`✅ [TraySelection] Trays loaded:`, {
        trayCount: response.trays?.length || 0,
        limitedCount: limitedTrays.length,
        hasInstances: !!response.instances,
        searchTerm: searchTermStr || 'none',
        trayIds: limitedTrays.map(t => t.id),
        trayNames: limitedTrays.map(t => t.name),
        sorted: searchTermStr ? 'yes (prioritized)' : 'no',
      });

      // Clear selection when new trays are loaded (especially after search)
      // This ensures we don't show levels from a previously selected tray
      if (searchTermStr && searchTermStr.trim()) {
        console.log('🔵 [TraySelection] Clearing selection after search to avoid showing wrong tray');
        dispatch(clearSelection());
        setShowLevels(false);
        setShowInstances(false);
      }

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
      // Check if request was aborted - this is expected and should be ignored
      if (abortController.signal.aborted) {
        console.log('🛑 [TraySelection] Request was aborted (expected when cancelling previous request)');
        return;
      }

      // Check if error is an AbortError
      if (err?.name === 'AbortError' || err?.message?.includes('aborted')) {
        console.log('🛑 [TraySelection] Request was aborted (AbortError)');
        return;
      }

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
        detailedMessage = 'Your session has expired. Please log in again.';
        // Show alert for 401 errors
        Alert.alert(
          'Session Expired',
          'Your session has expired. Please log in again.',
          [
            {
              text: 'OK',
              onPress: () => {
                dispatch(logout());
                router.push('/client-selection');
              },
            },
          ]
        );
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
    console.log('🔵 [TraySelection] Tray selected:', {
      id: tray.id,
      name: tray.name,
      type: tray.type,
      hasLevels: !!tray.levels,
      levelsType: typeof tray.levels,
      levelsIsArray: Array.isArray(tray.levels),
      levelKeys: tray.levels ? (Array.isArray(tray.levels) ? `array[${tray.levels.length}]` : Object.keys(tray.levels).filter(k => k.match(/^\d+$/))) : [],
      levelCount: tray.levels ? (Array.isArray(tray.levels) ? tray.levels.length : Object.keys(tray.levels).filter(k => k.match(/^\d+$/)).length) : 0,
      fullTrayObject: JSON.stringify(tray, null, 2).substring(0, 500), // First 500 chars for debugging
    });

    // Double-check: ensure we're selecting the exact tray object that was clicked
    const currentTrays = filteredTrays.length > 0 ? filteredTrays : trays;
    const exactTray = currentTrays.find(t => t.id === tray.id);
    if (!exactTray) {
      console.error('🔴 [TraySelection] ERROR: Tray not found in current trays list!', {
        clickedTrayId: tray.id,
        availableTrayIds: currentTrays.map(t => t.id),
      });
      Alert.alert('Error', `Tray ${tray.id} not found in current list. Please try again.`);
      return;
    }

    console.log('✅ [TraySelection] Confirmed tray exists in list, selecting:', exactTray.id);
    console.log('🔵 [TraySelection] Tray levels data:', {
      hasLevels: !!exactTray.levels,
      levelsType: typeof exactTray.levels,
      levelsIsArray: Array.isArray(exactTray.levels),
      levelsKeys: exactTray.levels ? Object.keys(exactTray.levels) : [],
      levelsCount: exactTray.levels ? (Array.isArray(exactTray.levels) ? exactTray.levels.length : Object.keys(exactTray.levels).length) : 0,
    });
    dispatch(selectTray(exactTray));
    // Show levels first (not instances)
    setShowLevels(true);
    setShowInstances(false);

    // Load image URLs for levels - use exactTray, not tray
    if (exactTray.levels && selectedClient) {
      const imageUrls: Record<string, string> = {};
      const levelKeys = Object.keys(exactTray.levels).filter(k => k.match(/^\d+$/));
      console.log('🔵 [TraySelection] Found level keys:', levelKeys);

      // Fetch image URLs for each level in parallel
      const imagePromises = levelKeys.map(async (levelKey) => {
        try {
          setLoadingImages(prev => ({ ...prev, [levelKey]: true }));
          const token = (await authService.getStoredTokens())?.tokens?.accessToken;
          const response = await fetch(
            `${APP_CONFIG.apiBaseUrl}/api/v2/images/tray/${exactTray.id}/level/${levelKey}?expiration=3600`,
            {
              headers: {
                'Authorization': `Bearer ${token || ''}`,
                'Content-Type': 'application/json',
              },
            }
          );

          if (response.ok) {
            const data = await response.json();
            console.log(`✅ [TraySelection] Image URL fetched for level ${levelKey}:`, data.url ? 'Success' : 'No URL');
            if (data.url) {
              imageUrls[levelKey] = data.url;
            } else {
              console.warn(`⚠️ [TraySelection] No URL in response for level ${levelKey}:`, data);
            }
          } else {
            const errorText = await response.text();
            console.warn(`⚠️ [TraySelection] Failed to fetch image URL for level ${levelKey}:`, response.status, errorText);
          }
        } catch (err) {
          console.warn(`⚠️ [TraySelection] Error fetching image URL for level ${levelKey}:`, err);
        } finally {
          setLoadingImages(prev => ({ ...prev, [levelKey]: false }));
        }
      });

      await Promise.all(imagePromises);
      setLevelImageUrls(imageUrls);
    }

    // Load instances in background (for later use)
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

  const handleLevelSelect = (level: number) => {
    dispatch(selectLevel(level));
    // Level selected - user can now validate
    // Don't automatically show instances - let user click Validate button
  };

  const handleInstanceSelect = (instance: TrayInstance) => {
    dispatch(selectInstance(instance));
    // Instance selected, ready to continue
  };

  const handleValidate = () => {
    if (!selectedTray) {
      Alert.alert('Error', 'Please select a tray');
      return;
    }

    if (selectedLevel === null) {
      Alert.alert('Error', 'Please select a level');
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
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollViewContent}
        showsVerticalScrollIndicator={true}
        bounces={Platform.OS !== 'web'}
      >
        {/* Header with title and logout button */}
        <View style={styles.header}>
          <View style={styles.headerTitleContainer}>
            <Text style={styles.title}>
              {showLevels ? 'Select Level' : showInstances ? 'Select Instance' : 'Select Tray'}
            </Text>
            <Text style={styles.subtitle}>
              {showLevels && selectedTray
                ? `${selectedTray.name || selectedTray.id}`
                : selectedClient
                  ? `${selectedClient.toUpperCase()} - Spot Check`
                  : 'Choose a tray to validate'}
            </Text>
          </View>
          {!showLevels && !showInstances && (
            <TouchableOpacity
              style={styles.logoutButton}
              onPress={handleLogout}
            >
              <Text style={styles.logoutButtonText}>Logout</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Quick Test with Image Button - Only show when viewing tray list */}
        {!showInstances && !showLevels && (
          <View style={[styles.scanButtonContainer, styles.contentPadding]}>
            <TouchableOpacity
              style={[styles.scanButton, styles.quickTestButton]}
              onPress={() => router.push('/spot-check/test-validation')}
            >
              <Text style={styles.scanButtonText}>🧪 Quick test with image</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Scan Barcode Button - Only show when viewing tray list */}
        {!showInstances && !showLevels && (
          <View style={[styles.scanButtonContainer, styles.contentPadding]}>
            <TouchableOpacity
              style={styles.scanButton}
              onPress={() => router.push('/spot-check/barcode-scanner')}
            >
              <Text style={styles.scanButtonText}>📷 Scan Barcode</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Test Text - Only show when viewing tray list */}
        {!showInstances && !showLevels && (
          <View style={[styles.testContainer, styles.contentPadding]}>
            <Text style={styles.testText}>Test with: 6541-8-005;6541-8-105</Text>
          </View>
        )}

        {/* Search Bar - Only show when viewing tray list */}
        {!showInstances && !showLevels && (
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
        )}


        {/* Selection Summary - Only show when viewing tray list */}
        {!showInstances && !showLevels && (selectedTray || selectedInstance || selectedLevel !== null) && (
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
                  <ActivityIndicator size="large" color="#14b8a6" />
                  <Text style={styles.loadingText}>Loading trays...</Text>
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
              scrollEnabled={false}
              nestedScrollEnabled={true}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={[
                    styles.trayItem,
                    selectedTray?.id === item.id && styles.trayItemSelected,
                  ]}
                  onPress={() => {
                    console.log('🔵 [TraySelection] Tray item clicked:', {
                      id: item.id,
                      name: item.name,
                      type: item.type,
                    });
                    handleTraySelect(item);
                  }}
                >
                  <View style={styles.trayItemContent}>
                    <Text style={styles.trayItemName}>{item.name || item.id}</Text>
                    <Text style={styles.trayItemType}>{item.type || item.id}</Text>
                    {item.manufacturer && (
                      <Text style={styles.trayItemManufacturer}>{item.manufacturer}</Text>
                    )}
                    <View style={styles.levelsContainer}>
                      <Text style={styles.levelsLabel}>
                        {(() => {
                          if (!item.levels) {
                            return 'Levels: none';
                          }
                          const levelKeys = Object.keys(item.levels).filter(k => k.match(/^\d+$/));
                          const levelCount = levelKeys.length;
                          if (levelCount === 0) {
                            return 'Levels: none';
                          }
                          return `Levels: ${levelCount}`;
                        })()}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.trayItemArrow}>→</Text>
                </TouchableOpacity>
              )}
              ListEmptyComponent={
                <View style={styles.emptyContainer}>
                  {isLoading ? (
                    <View style={styles.loadingContainer}>
                      <ActivityIndicator size="large" color="#14b8a6" />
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
                dispatch(clearSelection());
                // Reload trays when going back, preserving search term
                if (selectedClient && isAuthenticated && !overrideMode) {
                  const searchToUse = localSearchTerm || searchTerm || undefined;
                  loadTrays(searchToUse);
                }
              }}
            >
              <Text style={styles.backButtonText}>← Back to Trays</Text>
            </TouchableOpacity>
            <Text style={styles.sectionTitle}>Select Instance</Text>
            <FlatList
              data={instances[selectedTray.id] || []}
              keyExtractor={(item) => item.id}
              scrollEnabled={false}
              nestedScrollEnabled={true}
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

        {/* Level Selection - Cards with Images */}
        {showLevels && selectedTray && (
          <View style={styles.listContainer}>
            <View style={styles.contentPadding}>
              <TouchableOpacity
                style={styles.backButton}
                onPress={() => {
                  setShowLevels(false);
                  dispatch(clearSelection());
                  // Reload trays when going back, preserving search term
                  if (selectedClient && isAuthenticated && !overrideMode) {
                    const searchToUse = localSearchTerm || searchTerm || undefined;
                    loadTrays(searchToUse);
                  }
                }}
              >
                <Text style={styles.backButtonText}>← Back to Trays</Text>
              </TouchableOpacity>
            </View>
            {(() => {
              // Debug logging removed to reduce console noise

              // Handle different level data structures
              let levelItems: Array<{ level: number; levelData: any }> = [];

              if (selectedTray.levels) {
                if (typeof selectedTray.levels === 'object' && !Array.isArray(selectedTray.levels)) {
                  // Levels is an object with keys like "0", "1", "2"
                  const levelKeys = Object.keys(selectedTray.levels)
                    .filter(key => key.match(/^\d+$/)) // Only numeric level keys
                    .sort((a, b) => parseInt(a) - parseInt(b));

                  levelItems = levelKeys.map(key => ({
                    level: parseInt(key),
                    levelData: selectedTray.levels![key],
                  }));
                } else if (Array.isArray(selectedTray.levels)) {
                  // Levels is an array
                  levelItems = selectedTray.levels.map((levelData: any, index: number) => ({
                    level: index,
                    levelData: levelData,
                  }));
                }
              }

              // If no levels found but we have a reference_path, create at least one level
              if (levelItems.length === 0 && selectedTray.reference_path) {
                console.log('⚠️ [TraySelection] No levels found, creating default level from reference_path');
                levelItems = [{ level: 0, levelData: { reference_path: selectedTray.reference_path } }];
              }

              // If still no levels, show a default set (0-5) as fallback
              if (levelItems.length === 0) {
                console.log('⚠️ [TraySelection] No level data, showing default levels 0-5');
                levelItems = [0, 1, 2, 3, 4, 5].map(level => ({
                  level,
                  levelData: null,
                }));
              }

              // Reduced logging - only log if there's an issue
              if (levelItems.length === 0) {
                console.warn('⚠️ [TraySelection] No level items to render');
              }

              return (
                <View style={styles.levelListContent}>
                  {levelItems.length === 0 ? (
                    <View style={styles.emptyContainer}>
                      <Text style={styles.emptyText}>No levels available for this tray</Text>
                      <Text style={styles.emptySubtext}>Tray ID: {selectedTray.id}</Text>
                    </View>
                  ) : (
                    levelItems.map((item) => {
                      // Use pre-fetched image URL if available
                      let imageUrl: string | undefined = levelImageUrls[item.level.toString()];

                      // If not pre-fetched, try to get from level data
                      if (!imageUrl) {
                        const levelData = item.levelData;
                        let imagePath: string | undefined;

                        if (levelData && typeof levelData === 'object' && levelData !== null) {
                          imagePath = levelData.reference_path ||
                            levelData.reference ||
                            levelData.image ||
                            levelData.imageUrl;
                        }

                        // Fallback to tray reference_path
                        if (!imagePath) {
                          imagePath = selectedTray.reference_path;
                        }

                        // Only use direct URLs, not API endpoints
                        if (imagePath) {
                          if (imagePath.startsWith('http://') || imagePath.startsWith('https://')) {
                            // Already a full URL - use directly
                            imageUrl = imagePath;
                          } else if (imagePath.startsWith('s3://') || (imagePath.includes('/') && !imagePath.startsWith('http'))) {
                            // S3 path or relative path - trigger async fetch
                            // This will be handled by useEffect below
                            imageUrl = undefined;
                          } else {
                            // Try to use as-is (might be a relative path that works)
                            imageUrl = imagePath;
                          }
                        }
                      }

                      // Check if this image is currently loading
                      const isFetching = loadingImages[item.level.toString()];

                      return (
                        <TouchableOpacity
                          key={`level-${item.level}`}
                          style={[
                            styles.levelCard,
                            selectedLevel === item.level && styles.levelCardSelected,
                          ]}
                          onPress={() => handleLevelSelect(item.level)}
                          activeOpacity={0.8}
                        >
                          {isFetching ? (
                            <View style={styles.levelCardLoading}>
                              <ActivityIndicator size="large" color="#14b8a6" />
                              <Text style={styles.levelCardLoadingText}>Loading image...</Text>
                            </View>
                          ) : imageUrl ? (
                            <View style={styles.levelCardImageContainer}>
                              <Image
                                source={{ uri: imageUrl }}
                                style={styles.levelCardImage}
                                resizeMode="cover"
                                onError={(error) => {
                                  console.log('⚠️ [TraySelection] Image load error for level', item.level, ':', error.nativeEvent.error);
                                  console.log('⚠️ [TraySelection] Failed image URL:', imageUrl);
                                }}
                                onLoad={(e) => {
                                  // Get image dimensions from the event
                                  const source = e.nativeEvent.source || {};
                                  let width = source.width || e.nativeEvent.width;
                                  let height = source.height || e.nativeEvent.height;

                                  // Fallback: Try to get dimensions from the Image element itself (web)
                                  if ((!width || !height) && Platform.OS === 'web') {
                                    const target = e.target as HTMLImageElement;
                                    if (target && target.naturalWidth && target.naturalHeight) {
                                      width = target.naturalWidth;
                                      height = target.naturalHeight;
                                    }
                                  }

                                  if (width && height) {
                                    setLevelImageDimensions(prev => ({
                                      ...prev,
                                      [item.level.toString()]: { width, height },
                                    }));
                                    console.log('✅ [TraySelection] Image loaded successfully for level', item.level, `(${width}x${height})`);
                                  } else {
                                    // Fallback: Try Image.getSize
                                    Image.getSize(
                                      imageUrl,
                                      (imgWidth, imgHeight) => {
                                        setLevelImageDimensions(prev => ({
                                          ...prev,
                                          [item.level.toString()]: { width: imgWidth, height: imgHeight },
                                        }));
                                        // Reduced logging - only log errors
                                        if (!imgWidth || !imgHeight) {
                                          console.error('❌ [TraySelection] Failed to get image dimensions for level', item.level);
                                        }
                                      },
                                      (error) => {
                                        console.warn('⚠️ [TraySelection] Failed to get image size for level', item.level, error);
                                      }
                                    );
                                  }
                                }}
                              />
                              {/* Guide Frame Overlay - Always visible when image is loaded */}
                              {levelImageDimensions[item.level.toString()] && (
                                <PolygonOverlay
                                  polygons={[]} // No polygons, just show guide frame
                                  imageWidth={levelImageDimensions[item.level.toString()].width}
                                  imageHeight={levelImageDimensions[item.level.toString()].height}
                                  containerStyle={styles.levelCardGuideFrame}
                                  showGuideFrame={true} // Always show guide frame
                                />
                              )}
                            </View>
                          ) : (
                            <View style={styles.levelCardPlaceholder}>
                              <Text style={styles.levelCardPlaceholderText}>Level {item.level}</Text>
                              <Text style={styles.levelCardPlaceholderSubtext}>No image available</Text>
                            </View>
                          )}
                          <View style={styles.levelCardOverlay}>
                            <Text
                              style={[
                                styles.levelCardText,
                                selectedLevel === item.level && styles.levelCardTextSelected,
                              ]}
                            >
                              Level {item.level}
                            </Text>
                          </View>
                        </TouchableOpacity>
                      );
                    })
                  )}
                </View>
              );
            })()}
          </View>
        )}

        {/* Validate Button - Only show when level is selected */}
        {showLevels && selectedTray && selectedLevel !== null && (
          <View style={[styles.contentPadding, styles.validateButtonContainer]}>
            <TouchableOpacity
              style={styles.validateButton}
              onPress={handleValidate}
            >
              <Text style={styles.validateButtonText}>Validate</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  scrollView: {
    flex: 1,
  },
  scrollViewContent: {
    paddingBottom: 20, // Extra padding at bottom to ensure content is fully visible
    ...(Platform.OS === 'web' ? {
      minHeight: '100%',
    } : {}),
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
    color: '#14b8a6',
  },
  subtitle: {
    fontSize: 16,
    color: '#666',
    fontWeight: '500',
  },
  logoutButton: {
    backgroundColor: '#14b8a6',
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 8,
    marginLeft: 16,
    shadowColor: '#14b8a6',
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
  scanButtonContainer: {
    alignItems: 'center',
    marginBottom: 12,
  },
  scanButton: {
    backgroundColor: '#14b8a6',
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 8,
    shadowColor: '#14b8a6',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 4,
  },
  quickTestButton: {
    backgroundColor: '#10b981',
    marginBottom: 12,
  },
  scanButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
  },
  testText: {
    fontSize: 10,
    color: '#999',
    fontWeight: '400',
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
    color: '#14b8a6',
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
    color: '#14b8a6',
    fontWeight: '600',
  },
  refreshButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: '#F3E8FF',
    borderRadius: 8,
  },
  refreshButtonText: {
    color: '#14b8a6',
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
    color: '#14b8a6',
    fontWeight: '600',
  },
  retryButtonInline: {
    marginTop: 12,
    paddingVertical: 10,
    paddingHorizontal: 20,
    backgroundColor: '#14b8a6',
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
    borderColor: '#14b8a6',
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
  levelsContainer: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
  },
  levelsLabel: {
    fontSize: 12,
    color: '#666',
    fontWeight: '500',
  },
  levelsKeys: {
    fontSize: 11,
    color: '#999',
    marginLeft: 4,
  },
  trayItemArrow: {
    fontSize: 20,
    color: '#666',
    marginLeft: 12,
  },
  levelListContent: {
    paddingHorizontal: 16,
    paddingVertical: 16,
    paddingBottom: 100, // Extra padding at bottom to ensure validate button is visible
  },
  levelCard: {
    width: '100%',
    height: 280,
    borderRadius: 16,
    overflow: 'hidden',
    marginBottom: 20,
    borderWidth: 2,
    borderColor: '#e0e0e0',
    backgroundColor: '#f9f9f9',
    position: 'relative',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  levelCardSelected: {
    borderColor: '#14b8a6',
    borderWidth: 3,
    shadowColor: '#14b8a6',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  levelCardImageContainer: {
    width: '100%',
    height: '100%',
    position: 'absolute',
  },
  levelCardImage: {
    width: '100%',
    height: '100%',
  },
  levelCardGuideFrame: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    pointerEvents: 'none',
  },
  levelCardLoading: {
    width: '100%',
    height: '100%',
    backgroundColor: '#f5f5f5',
    justifyContent: 'center',
    alignItems: 'center',
  },
  levelCardLoadingText: {
    marginTop: 12,
    fontSize: 14,
    color: '#14b8a6',
    fontWeight: '600',
  },
  levelCardPlaceholder: {
    width: '100%',
    height: '100%',
    backgroundColor: '#e0e0e0',
    justifyContent: 'center',
    alignItems: 'center',
  },
  levelCardPlaceholderText: {
    fontSize: 24,
    fontWeight: '700',
    color: '#666',
    marginBottom: 8,
  },
  levelCardPlaceholderSubtext: {
    fontSize: 14,
    color: '#999',
    fontWeight: '400',
  },
  levelCardOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  levelCardText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#fff',
    textAlign: 'center',
  },
  levelCardTextSelected: {
    color: '#F3E8FF',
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
    backgroundColor: '#14b8a6',
    borderColor: '#14b8a6',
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
    color: '#14b8a6',
    fontWeight: '700',
  },
  validateButtonContainer: {
    marginTop: 20,
    marginBottom: 40, // Extra bottom padding to ensure button is visible
  },
  validateButton: {
    backgroundColor: '#14b8a6',
    paddingVertical: 18,
    paddingHorizontal: 32,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 0, // Removed marginTop since container has it
    marginBottom: 0, // Removed marginBottom since container has it
    shadowColor: '#14b8a6',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  validateButtonText: {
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
