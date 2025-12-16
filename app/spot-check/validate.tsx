import { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert, ScrollView, Image, ActivityIndicator, TextInput } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useAppDispatch } from '../../src/hooks/useAppDispatch';
import { useAppSelector } from '../../src/hooks/useAppSelector';
import { 
  setValidationLoading, 
  setValidationResults, 
  setValidationError,
  addUserResolution,
  resolveAllIssues,
  setNotes,
  setSubmitting,
  setSubmitSuccess,
  setSubmitError,
  clearValidation,
  setImage,
} from '../../src/stores/validationSlice';
import { validationService } from '../../src/services/validationService';
import { authService } from '../../src/services/authService';
import LoadingScreen from '../../src/components/LoadingScreen';
import ErrorScreen from '../../src/components/ErrorScreen';
import PolygonOverlay, { PolygonData } from '../../src/components/PolygonOverlay';

/**
 * Validation Results Screen
 * Phase 1: Spot Check Workflow
 * 
 * Features:
 * - Display captured image
 * - Run ML validation
 * - Show validation results (detected/missing instruments)
 * - Allow user to resolve conflicts
 * - Submit validation (capture + record)
 */
export default function ValidateScreen() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { selectedTray, selectedLevel, selectedInstance } = useAppSelector((state) => state.tray);
  const { selectedClient, user } = useAppSelector((state) => state.auth);
  const {
    imageUri,
    imageBase64,
    imageWidth,
    imageHeight,
    validationResults,
    isLoading,
    error,
    userResolutions,
    additionalInstruments,
    notes,
    resolvedIssues,
    allResolved,
    isSubmitting,
    submitError,
    submitSuccess,
  } = useAppSelector((state) => state.validation);

  const [localNotes, setLocalNotes] = useState(notes);
  const [actualImageDimensions, setActualImageDimensions] = useState<{ width: number; height: number } | null>(null);
  const [displayedImageLayout, setDisplayedImageLayout] = useState<{ x: number; y: number; width: number; height: number } | null>(null);
  const [containerLayout, setContainerLayout] = useState<{ width: number; height: number } | null>(null);

  // Run validation when screen loads (if image exists and validation not run yet)
  const [hasRunValidation, setHasRunValidation] = useState(false);

  // Calculate where the image is actually displayed (with resizeMode="contain")
  // Use useCallback to ensure we always have the latest values
  const calculateDisplayedLayout = useCallback((
    containerWidth: number,
    containerHeight: number,
    imgWidth?: number,
    imgHeight?: number
  ) => {
    // Use provided dimensions or fall back to state
    const imageW = imgWidth ?? actualImageDimensions?.width ?? imageWidth ?? 5472;
    const imageH = imgHeight ?? actualImageDimensions?.height ?? imageHeight ?? 3648;
    
    if (!imageW || !imageH || !containerWidth || !containerHeight || containerWidth <= 0 || containerHeight <= 0) {
      console.log('⚠️ Cannot calculate layout - missing dimensions:', {
        imageW, imageH, containerWidth, containerHeight
      });
      return;
    }
    
    const imgAspect = imageW / imageH;
    const containerAspect = containerWidth / containerHeight;
    
    let displayedWidth: number;
    let displayedHeight: number;
    let offsetX = 0;
    let offsetY = 0;
    
    // Calculate how resizeMode="contain" positions the image
    if (imgAspect > containerAspect) {
      // Image is wider - fit to container width, center vertically
      displayedWidth = containerWidth;
      displayedHeight = containerWidth / imgAspect;
      offsetY = (containerHeight - displayedHeight) / 2;
    } else {
      // Image is taller - fit to container height, center horizontally
      displayedHeight = containerHeight;
      displayedWidth = containerHeight * imgAspect;
      offsetX = (containerWidth - displayedWidth) / 2;
    }
    
    const layout = {
      x: offsetX,
      y: offsetY,
      width: displayedWidth,
      height: displayedHeight,
    };
    
    setDisplayedImageLayout(layout);
    
    console.log('📐 Calculated displayed image layout:', {
      container: { width: containerWidth, height: containerHeight, aspect: containerAspect.toFixed(4) },
      image: { width: imageW, height: imageH, aspect: imgAspect.toFixed(4) },
      displayed: layout,
      displayedAspect: (displayedWidth / displayedHeight).toFixed(4),
    });
  }, [actualImageDimensions, imageWidth, imageHeight]);

  // Recalculate layout when dimensions change
  useEffect(() => {
    if (containerLayout && (actualImageDimensions || (imageWidth && imageHeight))) {
      calculateDisplayedLayout(containerLayout.width, containerLayout.height);
    }
  }, [containerLayout, actualImageDimensions, imageWidth, imageHeight, calculateDisplayedLayout]);

  // Extract polygons from validation results
  // Backend returns array format: [{ slot_index, uuid, setting: {empty, fitted}, normalised_polygon }]
  // This matches tray_builder format exactly - extract directly from raw_results array
  const extractPolygons = (results: any): PolygonData[] => {
    const polygons: PolygonData[] = [];
    
    if (!results) {
      console.log('⚠️ [extractPolygons] No results provided');
      return polygons;
    }

    console.log('🔵 [extractPolygons] Extracting polygons from:', {
      type: typeof results,
      isArray: Array.isArray(results),
      hasDetected: !!results.detected_instruments,
      hasMissing: !!results.missing_instruments,
      hasRawResults: !!results.raw_results,
      rawResultsLength: results.raw_results?.length || 0,
    });

    // PRIORITY 1: Extract from raw_results array (direct from backend, same as tray_builder)
    // This is the primary source - backend returns array format with normalised_polygon
    if (results.raw_results && Array.isArray(results.raw_results)) {
      console.log('✅ [extractPolygons] Extracting from raw_results array:', results.raw_results.length, 'items');
      results.raw_results.forEach((item: any, index: number) => {
        if (item.normalised_polygon && Array.isArray(item.normalised_polygon) && item.normalised_polygon.length > 0) {
          // Determine status from setting (same as tray_builder)
          const status = item.setting?.empty === true ? 'empty' : 
                        item.setting?.fitted === true ? 'detected' : 'missing';
          
          polygons.push({
            points: item.normalised_polygon.map((p: any) => {
              // Handle both [x, y] and {x, y} formats
              // normalised_polygon is already normalized (0-1 range)
              if (Array.isArray(p) && p.length >= 2) {
                return [Number(p[0]), Number(p[1])] as [number, number];
              }
              return [Number(p.x || 0), Number(p.y || 0)] as [number, number];
            }),
            uuid: item.uuid,
            status: status as 'detected' | 'missing' | 'empty',
            color: status === 'detected' ? '#4CAF50' : status === 'missing' ? '#F44336' : '#FF9800', // Green/Red/Orange
          });
          
          console.log(`✅ [extractPolygons] Added polygon for ${item.uuid}:`, {
            status,
            pointCount: item.normalised_polygon.length,
            firstPoint: item.normalised_polygon[0],
            setting: item.setting,
          });
        } else {
          console.log(`⚠️ [extractPolygons] Item ${index} (${item.uuid}) has no valid polygon:`, {
            hasPolygon: !!item.normalised_polygon,
            isArray: Array.isArray(item.normalised_polygon),
            length: item.normalised_polygon?.length || 0,
          });
        }
      });
    }

    // PRIORITY 2: If results is directly an array (raw backend response, not transformed)
    if (Array.isArray(results) && results.length > 0) {
      console.log('✅ [extractPolygons] Results is directly an array:', results.length, 'items');
      results.forEach((item: any, index: number) => {
        if (item.normalised_polygon && Array.isArray(item.normalised_polygon) && item.normalised_polygon.length > 0) {
          const status = item.setting?.empty === true ? 'empty' : 
                        item.setting?.fitted === true ? 'detected' : 'missing';
          polygons.push({
            points: item.normalised_polygon.map((p: any) => {
              if (Array.isArray(p) && p.length >= 2) {
                return [Number(p[0]), Number(p[1])] as [number, number];
              }
              return [Number(p.x || 0), Number(p.y || 0)] as [number, number];
            }),
            uuid: item.uuid,
            status: status as 'detected' | 'missing' | 'empty',
            color: status === 'detected' ? '#4CAF50' : status === 'missing' ? '#F44336' : '#FF9800',
          });
        }
      });
    }

    // PRIORITY 3: Fallback to transformed format (detected_instruments/missing_instruments)
    // This should only be used if raw_results is not available
    if (polygons.length === 0) {
      console.log('⚠️ [extractPolygons] No polygons from raw_results, trying transformed format');
      
      if (results.detected_instruments && Array.isArray(results.detected_instruments)) {
        results.detected_instruments.forEach((inst: any) => {
          if (inst.normalised_polygon || inst.polygon) {
            const poly = inst.normalised_polygon || inst.polygon;
            if (poly && Array.isArray(poly) && poly.length > 0) {
              polygons.push({
                points: poly.map((p: any) => {
                  if (Array.isArray(p) && p.length >= 2) {
                    return [Number(p[0]), Number(p[1])] as [number, number];
                  }
                  return [Number(p.x || 0), Number(p.y || 0)] as [number, number];
                }),
                uuid: inst.uuid,
                status: 'detected',
                color: '#4CAF50',
              });
            }
          }
        });
      }

      if (results.missing_instruments && Array.isArray(results.missing_instruments)) {
        results.missing_instruments.forEach((inst: any) => {
          if (inst.normalised_polygon || inst.polygon) {
            const poly = inst.normalised_polygon || inst.polygon;
            if (poly && Array.isArray(poly) && poly.length > 0) {
              polygons.push({
                points: poly.map((p: any) => {
                  if (Array.isArray(p) && p.length >= 2) {
                    return [Number(p[0]), Number(p[1])] as [number, number];
                  }
                  return [Number(p.x || 0), Number(p.y || 0)] as [number, number];
                }),
                uuid: inst.uuid,
                status: 'missing',
                color: '#F44336',
              });
            }
          }
        });
      }
    }

    console.log('✅ [extractPolygons] Total polygons extracted:', polygons.length);
    if (polygons.length > 0) {
      console.log('🔵 [extractPolygons] Sample polygon:', {
        uuid: polygons[0].uuid,
        status: polygons[0].status,
        pointCount: polygons[0].points.length,
        firstPoint: polygons[0].points[0],
      });
    }

    return polygons;
  };
  
  // Don't auto-run validation if coming from scanning screen (it's already running)
  useEffect(() => {
    // Only auto-run if we have image but no results and not loading
    // This handles the case where user navigates directly to validate screen
    if (imageUri && imageBase64 && !validationResults && !isLoading && !error && selectedTray && selectedLevel !== null && !hasRunValidation) {
      setHasRunValidation(true);
      runValidation();
    }
  }, [imageUri, imageBase64, selectedTray, selectedLevel]);

  const handleTestImage = async () => {
    try {
      // Mobile/iOS: Use expo-image-picker
      // Request permission
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission needed', 'Please grant access to your photo library');
        return;
      }

      // Pick image
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: false,
        quality: 1,
        base64: true,
      });

      if (!result.canceled && result.assets[0]) {
        const asset = result.assets[0];
        
        // Process image similar to camera capture
        const { processCapturedImage } = await import('../../src/utils/imageUtils');
        const processed = await processCapturedImage(asset.uri, {
          quality: 0.87,
          maxWidth: 4032,
          maxHeight: 3024,
        });

        // Store in Redux
        dispatch(setImage({
          uri: processed.uri,
          base64: processed.base64,
          width: processed.width,
          height: processed.height,
        }));

        // Reset validation state to allow validation to run
        setHasRunValidation(false);
      }
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to load test image');
    }
  };

  const runValidation = async () => {
    if (!imageBase64 || !selectedTray || selectedLevel === null) {
      Alert.alert('Error', 'Missing image or tray information');
      return;
    }

    dispatch(setValidationLoading(true));

    try {
      const imageSizeMB = ((imageBase64.length * 3) / 4 / (1024 * 1024)).toFixed(2);
      console.log('🔵 [ValidateScreen] Running validation...', {
        tray_type: selectedTray.id,
        level: selectedLevel,
        image_size: `${imageSizeMB}MB`,
      });

      const response = await validationService.runValidation({
        tray_type: selectedTray.id,
        instance: undefined, // TODO: Get from selectedInstance if available
        level: selectedLevel.toString(),
        image_data: imageBase64,
        hardware_type: 'mobile',
      });

      console.log('✅ [ValidateScreen] Validation response received:', {
        hasResults: !!response.validation_results,
        detected: response.validation_results?.detected_instruments?.length || 0,
        missing: response.validation_results?.missing_instruments?.length || 0,
        rawResults: response.validation_results?.raw_results?.length || 0,
      });

      dispatch(setValidationResults(response.validation_results));
    } catch (err: any) {
      console.error('🔴 [ValidateScreen] Validation error:', err);
      const errorMessage = err?.message || 'Validation failed';
      dispatch(setValidationError(errorMessage));
      Alert.alert('Validation Error', errorMessage);
    }
  };

  const handleResolveInstrument = (instrumentUuid: string, resolution: 'present' | 'missing' | 'defect') => {
    dispatch(addUserResolution({
      instrument_uuid: instrumentUuid,
      resolution,
    }));
  };

  const handleSubmit = async () => {
    if (!imageBase64 || !selectedTray || selectedLevel === null || !selectedClient || !user) {
      Alert.alert('Error', 'Missing required information');
      return;
    }

    if (!validationResults) {
      Alert.alert('Error', 'No validation results to submit');
      return;
    }

    dispatch(setSubmitting(true));
    dispatch(setNotes(localNotes));

    try {
      // Calculate validation status
      const detectedCount = validationResults.detected_instruments?.length || 0;
      const missingCount = validationResults.missing_instruments?.length || 0;
      let validationStatus: 'pass' | 'fail' | 'partial' = 'pass';
      
      if (missingCount > 0) {
        validationStatus = detectedCount > 0 ? 'partial' : 'fail';
      }

      // Format instruments for record
      const instruments = [
        ...(validationResults.detected_instruments || []).map(inst => ({
          uuid: inst.uuid,
          status: 'detected' as const,
          confidence: inst.confidence,
        })),
        ...(validationResults.missing_instruments || []).map(inst => ({
          uuid: inst.uuid,
          status: 'missing' as const,
        })),
      ].map(inst => {
        const userResolution = userResolutions.find(r => r.instrument_uuid === inst.uuid);
        return {
          ...inst,
          user_resolution: userResolution?.resolution,
        };
      });

      // Submit both capture and record
      await validationService.submitValidation(
        {
          tray_type: selectedTray.id,
          instance: undefined, // TODO: Get from selectedInstance
          level: selectedLevel.toString(),
          context: 'Spot-check',
          base64: imageBase64,
          validation_results: validationResults,
          user_resolutions: userResolutions,
          additional_instruments: additionalInstruments,
          notes: localNotes,
          timestamp: Date.now(),
          user_id: user.userId || user.email,
        },
        {
          tray_type: selectedTray.id,
          instance: undefined, // TODO: Get from selectedInstance
          level: selectedLevel.toString(),
          context: 'Spot-check',
          validation_status: validationStatus,
          instruments,
          timestamp: Date.now(),
          user_id: user.userId || user.email,
        }
      );

      dispatch(setSubmitSuccess());
      Alert.alert(
        'Success',
        'Validation submitted successfully!',
        [
          {
            text: 'OK',
            onPress: () => {
              // Clear validation state and go back to tray selection
              dispatch(clearValidation());
              router.push('/spot-check/tray-selection');
            },
          },
        ]
      );
    } catch (err: any) {
      const errorMessage = err?.message || 'Failed to submit validation';
      dispatch(setSubmitError(errorMessage));
      
      // Handle token expiration
      if (err?.shouldRelogin || err?.status === 401 || err?.code === 'UNAUTHORIZED') {
        Alert.alert(
          'Session Expired',
          'Your session has expired. Please log in again.',
          [
            {
              text: 'OK',
              onPress: () => {
                // Clear validation state and go back to login
                dispatch(clearValidation());
                router.push('/client-selection');
              },
            },
          ]
        );
      } else {
        Alert.alert('Submission Error', errorMessage);
      }
    }
  };

  // Show loading if no image or validation in progress
  if (!imageUri || !imageBase64) {
    return (
      <View style={styles.container}>
        <Text style={styles.errorText}>No image available</Text>
        <TouchableOpacity style={styles.button} onPress={() => router.back()}>
          <Text style={styles.buttonText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (isLoading) {
    return (
      <LoadingScreen 
        message="Running validation..." 
        submessage="This may take a few seconds"
      />
    );
  }

  if (error) {
    return (
      <ErrorScreen
        message={error}
        onRetry={runValidation}
        onBack={() => router.back()}
      />
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={styles.backButton}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Validation Results</Text>
        <TouchableOpacity 
          onPress={handleTestImage}
          style={styles.testButton}
        >
          <Text style={styles.testButtonText}>📷 Test</Text>
        </TouchableOpacity>
      </View>

      {/* Tray Reference/Status Field */}
      {selectedInstance && (
        <View style={styles.trayReferenceContainer}>
          <Text style={styles.trayReferenceLabel}>
            {allResolved ? 'Tray Status' : 'Tray Reference'}
          </Text>
          <Text style={styles.trayReferenceValue}>
            {allResolved 
              ? 'Ready to submit' 
              : `No case found for ${selectedInstance.instance_id || selectedTray?.id || 'N/A'}`}
          </Text>
        </View>
      )}

      {/* Image Preview with Polygon Overlay */}
      {imageUri && (
        <View style={styles.imageContainer}>
          <View 
            style={styles.imageWrapper}
            onLayout={(e) => {
              // Get container dimensions
              const { width: containerWidth, height: containerHeight } = e.nativeEvent.layout;
              if (containerWidth > 0 && containerHeight > 0) {
                setContainerLayout({ width: containerWidth, height: containerHeight });
              }
            }}
          >
            <Image 
              source={{ uri: imageUri }} 
              style={styles.image} 
              resizeMode="contain"
              onLoad={(e) => {
                // Get actual image dimensions from the loaded image (mobile/iOS only)
                // This is what the backend sees when it decodes the base64
                const source = e.nativeEvent.source || {};
                const width = source.width;
                const height = source.height;
                
                if (width && height) {
                  // Use actual loaded image dimensions (what backend sees)
                  // This ensures polygons align correctly
                  setActualImageDimensions({ width, height });
                  console.log('✅ [Mobile] Image loaded with actual dimensions:', { width, height });
                  console.log('📊 [Mobile] Stored dimensions:', { storedWidth: imageWidth, storedHeight: imageHeight });
                  
                  // Warn if dimensions don't match stored dimensions
                  if (imageWidth && imageHeight && (width !== imageWidth || height !== imageHeight)) {
                    console.warn('⚠️ [Mobile] Dimension mismatch! Stored:', { imageWidth, imageHeight }, 'Actual:', { width, height });
                  }
                  // useEffect will recalculate layout automatically
                } else {
                  // Fallback: Use stored dimensions if we can't get actual
                  if (imageWidth && imageHeight) {
                    setActualImageDimensions({ width: imageWidth, height: imageHeight });
                    console.warn('⚠️ [Mobile] Could not get actual dimensions, using stored:', { imageWidth, imageHeight });
                    // useEffect will recalculate layout automatically
                  }
                }
              }}
            />
            {/* Render polygons if validation results exist */}
            {/* CRITICAL: Use backend-provided image dimensions (what backend used for normalization) */}
            {validationResults && displayedImageLayout && (() => {
              // Priority: backend dimensions > actual loaded dimensions > stored dimensions > defaults
              const backendWidth = validationResults.image_dimensions?.width;
              const backendHeight = validationResults.image_dimensions?.height;
              const finalWidth = backendWidth || actualImageDimensions?.width || imageWidth || 5472;
              const finalHeight = backendHeight || actualImageDimensions?.height || imageHeight || 3648;
              
              // Log dimension source for debugging
              if (backendWidth && backendHeight) {
                console.log('✅ [ValidateScreen] Using BACKEND image dimensions for polygons:', { width: backendWidth, height: backendHeight });
                if (actualImageDimensions && (actualImageDimensions.width !== backendWidth || actualImageDimensions.height !== backendHeight)) {
                  console.warn('⚠️ [ValidateScreen] Dimension mismatch! Backend:', { width: backendWidth, height: backendHeight }, 'Frontend detected:', actualImageDimensions);
                }
              } else {
                console.warn('⚠️ [ValidateScreen] Backend dimensions not available, using detected:', { width: finalWidth, height: finalHeight });
              }
              
              return (
                <PolygonOverlay
                  polygons={extractPolygons(validationResults)}
                  imageWidth={finalWidth}
                  imageHeight={finalHeight}
                  displayedLayout={displayedImageLayout}
                  containerStyle={styles.polygonOverlay}
                  showGuideFrame={true} // Show guide frame (square of action) for debugging
                />
              );
            })()}
          </View>
          <Text style={styles.imageInfo}>
            {imageWidth}x{imageHeight} • {((imageBase64.length * 3) / 4 / (1024 * 1024)).toFixed(2)}MB
          </Text>
        </View>
      )}

      {/* Validation Results */}
      {validationResults && (
        <View style={styles.resultsContainer}>
          <Text style={styles.sectionTitle}>Validation Results</Text>

          {/* Detected Instruments */}
          {validationResults.detected_instruments && validationResults.detected_instruments.length > 0 && (
            <View style={styles.instrumentsSection}>
              <Text style={styles.instrumentsTitle}>
                ✅ Detected ({validationResults.detected_instruments.length})
              </Text>
              {validationResults.detected_instruments.map((inst, index) => {
                const userResolution = userResolutions.find(r => r.instrument_uuid === inst.uuid);
                return (
                  <View key={index} style={styles.instrumentItem}>
                    <Text style={styles.instrumentName}>{inst.name || inst.uuid}</Text>
                    {inst.confidence && (
                      <Text style={styles.instrumentConfidence}>
                        Confidence: {(inst.confidence * 100).toFixed(1)}%
                      </Text>
                    )}
                    {userResolution && (
                      <Text style={styles.userResolution}>
                        Your resolution: {userResolution.resolution}
                      </Text>
                    )}
                    <View style={styles.resolutionButtons}>
                      <TouchableOpacity
                        style={[styles.resolutionButton, userResolution?.resolution === 'present' && styles.resolutionButtonActive]}
                        onPress={() => handleResolveInstrument(inst.uuid, 'present')}
                      >
                        <Text style={[styles.resolutionButtonText, userResolution?.resolution === 'present' && styles.resolutionButtonActiveText]}>
                          Present
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.resolutionButton, userResolution?.resolution === 'missing' && styles.resolutionButtonActive]}
                        onPress={() => handleResolveInstrument(inst.uuid, 'missing')}
                      >
                        <Text style={[styles.resolutionButtonText, userResolution?.resolution === 'missing' && styles.resolutionButtonActiveText]}>
                          Missing
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.resolutionButton, userResolution?.resolution === 'defect' && styles.resolutionButtonActive]}
                        onPress={() => handleResolveInstrument(inst.uuid, 'defect')}
                      >
                        <Text style={[styles.resolutionButtonText, userResolution?.resolution === 'defect' && styles.resolutionButtonActiveText]}>
                          Defect
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })}
            </View>
          )}

          {/* Missing Instruments / Issues */}
          {validationResults.missing_instruments && validationResults.missing_instruments.length > 0 && (
            <View style={styles.instrumentsSection}>
              <View style={styles.issuesHeader}>
                <Text style={styles.issuesTitle}>
                  Please Confirm {validationResults.missing_instruments.length} UNIVERSAL TIBIAL TEMPLATES Have Been Placed in the Correctly Labelled Slots
                </Text>
                <TouchableOpacity
                  style={styles.resolveAllButton}
                  onPress={() => dispatch(resolveAllIssues())}
                >
                  <Text style={styles.resolveAllButtonText}>Resolve all</Text>
                </TouchableOpacity>
              </View>
              {validationResults.missing_instruments.map((inst, index) => {
                const userResolution = userResolutions.find(r => r.instrument_uuid === inst.uuid);
                const isResolved = resolvedIssues.includes(inst.uuid);
                const status = isResolved ? 'resolved empty' : 'empty';
                return (
                  <View key={index} style={styles.issueItem}>
                    <Text style={styles.issueName}>
                      ⚠️ {inst.name || `#${inst.uuid.substring(0, 8)}`} - <Text style={styles.issueStatus}>{status}</Text>
                    </Text>
                    <View style={styles.resolutionButtons}>
                      <TouchableOpacity
                        style={[styles.resolutionButton, userResolution?.resolution === 'present' && styles.resolutionButtonActive]}
                        onPress={() => handleResolveInstrument(inst.uuid, 'present')}
                      >
                        <Text style={[styles.resolutionButtonText, userResolution?.resolution === 'present' && styles.resolutionButtonActiveText]}>
                          Present
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.resolutionButton, userResolution?.resolution === 'missing' && styles.resolutionButtonActive]}
                        onPress={() => handleResolveInstrument(inst.uuid, 'missing')}
                      >
                        <Text style={[styles.resolutionButtonText, userResolution?.resolution === 'missing' && styles.resolutionButtonActiveText]}>
                          Missing
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })}
              <TouchableOpacity style={styles.showAllButton}>
                <Text style={styles.showAllButtonText}>Show all instruments</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Notes */}
          <View style={styles.notesSection}>
            <Text style={styles.notesLabel}>Notes (optional):</Text>
            <TextInput
              style={styles.notesInput}
              value={localNotes}
              onChangeText={setLocalNotes}
              placeholder="Add any notes about this validation..."
              multiline
              numberOfLines={4}
            />
          </View>

          {/* Footer Buttons - Matching Reference Images */}
          <View style={styles.footerButtons}>
            <TouchableOpacity
              style={styles.footerButton}
              onPress={() => router.back()}
            >
              <Text style={styles.footerButtonText}>Cancel</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.footerButton}
              onPress={() => {
                // TODO: Implement loose instruments check
                Alert.alert('Loose Instruments', 'This feature will be implemented');
              }}
            >
              <Text style={styles.footerButtonText}>Loose Instruments</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.footerButton, styles.rescanButton]}
              onPress={() => router.push('/spot-check/camera')}
            >
              <Text style={[styles.footerButtonText, styles.rescanButtonText]}>Rescan</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.footerButton,
                styles.submitLevelButton,
                allResolved && styles.submitLevelButtonReady,
                (isSubmitting || submitSuccess || !allResolved) && !allResolved && styles.submitLevelButtonDisabled
              ]}
              onPress={handleSubmit}
              disabled={isSubmitting || submitSuccess || !allResolved}
            >
              {isSubmitting ? (
                <ActivityIndicator color="#fff" />
              ) : submitSuccess ? (
                <Text style={styles.submitLevelButtonText}>✓ Submitted</Text>
              ) : (
                <Text style={styles.submitLevelButtonText}>Submit level</Text>
              )}
            </TouchableOpacity>
          </View>

          {submitError && (
            <Text style={styles.errorText}>{submitError}</Text>
          )}
        </View>
      )}

      {/* Retry Button (if validation failed) */}
      {error && (
        <TouchableOpacity style={styles.retryButton} onPress={runValidation}>
          <Text style={styles.retryButtonText}>Retry Validation</Text>
        </TouchableOpacity>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  contentContainer: {
    padding: 16,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  backButton: {
    fontSize: 16,
    color: '#007AFF',
    fontWeight: '600',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    flex: 1,
    textAlign: 'center',
  },
  testButton: {
    backgroundColor: '#007AFF',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 6,
  },
  testButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  testButton: {
    backgroundColor: '#007AFF',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 6,
  },
  testButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  imageContainer: {
    marginBottom: 16,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: '#f5f5f5',
  },
  imageWrapper: {
    position: 'relative',
    width: '100%',
    minHeight: 300,
    aspectRatio: 3 / 2, // Match camera guide frame aspect ratio (3:2 landscape)
  },
  image: {
    width: '100%',
    height: '100%',
    backgroundColor: '#000',
  },
  polygonOverlay: {
    width: '100%',
    height: '100%',
  },
  imageInfo: {
    padding: 8,
    fontSize: 12,
    color: '#666',
    textAlign: 'center',
  },
  resultsContainer: {
    marginTop: 8,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 16,
  },
  instrumentsSection: {
    marginBottom: 24,
  },
  instrumentsTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 12,
    color: '#333',
  },
  missingTitle: {
    color: '#d32f2f',
  },
  instrumentItem: {
    backgroundColor: '#f9f9f9',
    padding: 12,
    borderRadius: 8,
    marginBottom: 8,
  },
  instrumentName: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 4,
  },
  instrumentConfidence: {
    fontSize: 14,
    color: '#666',
    marginBottom: 8,
  },
  userResolution: {
    fontSize: 14,
    color: '#007AFF',
    marginBottom: 8,
    fontStyle: 'italic',
  },
  resolutionButtons: {
    flexDirection: 'row',
    gap: 8,
  },
  resolutionButton: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 6,
    backgroundColor: '#e0e0e0',
    borderWidth: 1,
    borderColor: '#ccc',
  },
  resolutionButtonActive: {
    backgroundColor: '#007AFF',
    borderColor: '#007AFF',
  },
  resolutionButtonText: {
    fontSize: 14,
    color: '#333',
  },
  resolutionButtonActiveText: {
    color: '#fff',
  },
  notesSection: {
    marginBottom: 24,
  },
  notesLabel: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 8,
  },
  notesInput: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    minHeight: 100,
    textAlignVertical: 'top',
  },
  trayReferenceContainer: {
    backgroundColor: '#f5f5f5',
    padding: 12,
    borderRadius: 8,
    marginBottom: 16,
  },
  trayReferenceLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#666',
    marginBottom: 4,
  },
  trayReferenceValue: {
    fontSize: 16,
    color: '#333',
  },
  issuesHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  issuesTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    flex: 1,
    marginRight: 12,
  },
  resolveAllButton: {
    backgroundColor: '#007AFF',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 6,
  },
  resolveAllButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  issueItem: {
    backgroundColor: '#f9f9f9',
    padding: 12,
    borderRadius: 8,
    marginBottom: 8,
  },
  issueName: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 8,
    color: '#333',
  },
  issueStatus: {
    color: '#d32f2f',
    fontWeight: 'normal',
  },
  showAllButton: {
    marginTop: 12,
    paddingVertical: 8,
    alignItems: 'center',
  },
  showAllButtonText: {
    color: '#007AFF',
    fontSize: 14,
    fontWeight: '600',
  },
  footerButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 24,
    marginBottom: 16,
  },
  footerButton: {
    flex: 1,
    backgroundColor: 'rgba(102, 102, 102, 0.8)',
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  footerButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  rescanButton: {
    backgroundColor: '#00CED1', // Teal/green
  },
  rescanButtonText: {
    color: '#fff',
  },
  submitLevelButton: {
    backgroundColor: 'rgba(102, 102, 102, 0.8)',
  },
  submitLevelButtonReady: {
    backgroundColor: '#00CED1', // Teal/green when ready
  },
  submitLevelButtonDisabled: {
    opacity: 0.5,
  },
  submitLevelButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  retryButton: {
    backgroundColor: '#f5f5f5',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 16,
  },
  retryButtonText: {
    color: '#007AFF',
    fontSize: 16,
    fontWeight: '600',
  },
  errorText: {
    color: '#d32f2f',
    fontSize: 14,
    textAlign: 'center',
    marginTop: 8,
  },
  button: {
    backgroundColor: '#007AFF',
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 16,
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});
