import React, { useState } from 'react';
import { useRouter } from 'expo-router';
import { useAppSelector } from '../hooks/useAppSelector';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Pressable,
  TextInput,
  Alert,
  ActivityIndicator,
  Image,
  Platform,
  Modal,
  ScrollView,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import * as FileSystem from 'expo-file-system/legacy';
import Svg, { Polygon, Path, Text as SvgText, TSpan, Rect, G } from 'react-native-svg';
import { validationService } from '../services/validationService';
import { authService } from '../services/authService';
import { onnxService } from '../services/OnnxInferenceService';
import { APP_CONFIG } from '../utils/config';
import PolygonOverlay from './PolygonOverlay';

interface TestValidationCardProps {
  selectedClient?: string;
}

// Test resolution presets for resolution testing
const TEST_RESOLUTIONS = [
  { label: 'Original (Full Quality)', value: 'original', width: 0, height: 0 },
  { label: '5472×3648 (20MP - Kiosk Standard)', value: '5472x3648', width: 5472, height: 3648 },
  { label: '4032×3024 (12MP - Optimal)', value: '4032x3024', width: 4032, height: 3024 },
  { label: '3024×2268 (7MP - Minimum Recommended)', value: '3024x2268', width: 3024, height: 2268 },
  { label: '2400×1800 (4.3MP - Test Lower)', value: '2400x1800', width: 2400, height: 1800 },
  { label: '2000×1500 (3MP - Test Lower)', value: '2000x1500', width: 2000, height: 1500 },
  { label: '1600×1200 (1.9MP - Test Lower)', value: '1600x1200', width: 1600, height: 1200 },
];

export default function TestValidationCard({ selectedClient }: TestValidationCardProps) {
  const [trayType, setTrayType] = useState('6541-8-005;6541-8-105');
  const [level, setLevel] = useState('1');
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState('');
  const [validationResults, setValidationResults] = useState<any>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [imageDimensions, setImageDimensions] = useState<{ width: number; height: number } | null>(null);
  const [containerDimensions, setContainerDimensions] = useState<{ width: number; height: number } | null>(null);
  const [displayedImageLayout, setDisplayedImageLayout] = useState<{ x: number; y: number; width: number; height: number } | null>(null);
  const [hoveredPolygonIndex, setHoveredPolygonIndex] = useState<number | null>(null);
  const [testResolution, setTestResolution] = useState<string>('original');
  const [actualTestResolution, setActualTestResolution] = useState<{ width: number; height: number } | null>(null);

  // Zoom Modal State
  const [isZoomed, setIsZoomed] = useState(false);
  const [zoomLayout, setZoomLayout] = useState<{ x: number; y: number; width: number; height: number } | null>(null);

  const imageRef = React.useRef<any>(null);
  const router = useRouter();
  const reduxImageUri = useAppSelector((state) => state.validation.imageUri);
  const isValidationRunningRef = React.useRef<boolean>(false);

  const handleImagePress = () => {
    if (imageUri) {
      setIsZoomed(true);
    }
  };

  // Timer Effect
  React.useEffect(() => {
    let interval: NodeJS.Timeout;

    if (isProcessing) {
      const startTime = Date.now();
      interval = setInterval(() => {
        const elapsedSeconds = Math.floor((Date.now() - startTime) / 1000);
        const minutes = Math.floor(elapsedSeconds / 60);
        const seconds = elapsedSeconds % 60;
        setProgress(`${minutes}:${seconds.toString().padStart(2, '0')}`);
      }, 1000);
    }

    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isProcessing]);

  // Sync image from Redux (captured via CameraScreen)
  React.useEffect(() => {
    if (reduxImageUri && reduxImageUri !== imageUri) {
      console.log('✅ [TestValidationCard] Syncing image from Redux:', reduxImageUri);
      setImageUri(reduxImageUri);
      setSelectedImage(reduxImageUri);
      // Reset validation state for new image
      setValidationResults(null);
      setValidationError(null);
      setActualTestResolution(null);

      // Get dimensions for the new image
      Image.getSize(reduxImageUri, (width, height) => {
        setImageDimensions({ width, height });
      }, (error) => {
        console.warn('⚠️ [TestValidationCard] Failed to get image size:', error);
      });
    }
  }, [reduxImageUri]);

  // Calculate where the image is actually displayed (with resizeMode="contain")
  // Use useCallback to prevent infinite loops from function recreation
  const calculateDisplayedLayout = React.useCallback((
    containerWidth: number,
    containerHeight: number,
    imgWidth: number,
    imgHeight: number
  ) => {
    if (!imgWidth || !imgHeight || !containerWidth || !containerHeight || containerWidth <= 0 || containerHeight <= 0) {
      return;
    }

    const imgAspect = imgWidth / imgHeight;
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

    // Only update if layout actually changed (prevent infinite loops)
    setDisplayedImageLayout(prev => {
      if (prev &&
        Math.abs(prev.x - offsetX) < 0.1 &&
        Math.abs(prev.y - offsetY) < 0.1 &&
        Math.abs(prev.width - displayedWidth) < 0.1 &&
        Math.abs(prev.height - displayedHeight) < 0.1) {
        return prev; // No change, return previous to prevent re-render
      }
      return {
        x: offsetX,
        y: offsetY,
        width: displayedWidth,
        height: displayedHeight,
      };
    });
  }, []); // Empty deps - function doesn't depend on any props/state

  const pickImage = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 1,
      });

      if (!result.canceled && result.assets[0]) {
        const asset = result.assets[0];
        setImageUri(asset.uri);
        setSelectedImage(asset.uri);
        setImageDimensions({ width: asset.width, height: asset.height });
        setValidationResults(null);
        setValidationError(null);
        setActualTestResolution(null);
      }
    } catch (error) {
      console.error('Error picking image:', error);
      Alert.alert('Error', 'Failed to pick image');
    }
  };

  const takePhoto = async () => {
    // Navigate to our custom Camera Screen which has the overlay
    // Pass returnTo param so it knows to come back here instead of proceeding to scanning
    router.push({
      pathname: '/spot-check/camera',
      params: { returnTo: 'test-validation' }
    });
  };

  const imageToBase64 = async (uri: string, targetResolution?: { width: number; height: number }): Promise<{ base64: string; actualResolution: { width: number; height: number } }> => {
    try {
      // CRITICAL: Compress and resize image before sending to avoid 413 errors
      // Lambda Function URLs have a 6MB limit, so we need to compress
      console.log('🔄 [TestValidationCard] Compressing image before conversion...');

      const isWeb = Platform.OS === 'web' || typeof document !== 'undefined';

      if (isWeb) {
        console.log('✅ [TestValidationCard] Using WEB compression path (canvas)');
        // For web, use canvas to compress
        const response = await fetch(uri);
        const blob = await response.blob();
        const img = document.createElement('img');

        return new Promise(async (resolve, reject) => {
          const isLocal = APP_CONFIG.isLocalInference();

          img.onload = () => {
            try {
              const originalWidth = img.naturalWidth || img.width;
              const originalHeight = img.naturalHeight || img.height;
              let targetWidth = originalWidth;
              let targetHeight = originalHeight;

              if (isLocal && targetResolution && targetResolution.width > 0) {
                const aspectRatio = originalWidth / originalHeight;
                targetWidth = targetResolution.width;
                targetHeight = Math.round(targetWidth / aspectRatio);
                console.log(`✅ [TestValidationCard] Resizing (Web): ${originalWidth}x${originalHeight} → ${targetWidth}x${targetHeight}`);
              } else if (!isLocal) {
                // CLOUD: Max 3024px
                const maxWidth = 3024;
                if (originalWidth > maxWidth) {
                  const ratio = maxWidth / originalWidth;
                  targetWidth = maxWidth;
                  targetHeight = Math.round(originalHeight * ratio);
                }
              }

              const canvas = document.createElement('canvas');
              canvas.width = targetWidth;
              canvas.height = targetHeight;
              const ctx = canvas.getContext('2d');
              if (!ctx) { reject(new Error('Canvas context failed')); return; }
              ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

              canvas.toBlob((blob) => {
                if (!blob) { reject(new Error('Blob failed')); return; }
                const reader = new FileReader();
                reader.onloadend = () => {
                  const b64 = (reader.result as string).split(',')[1];
                  resolve({ base64: b64, actualResolution: { width: targetWidth, height: targetHeight } });
                };
                reader.readAsDataURL(blob);
              }, isLocal ? 'image/png' : 'image/jpeg', isLocal ? 1.0 : 0.85);
            } catch (e) { reject(e); }
          };
          img.onerror = () => reject(new Error('Image load error'));
          img.src = URL.createObjectURL(blob);
        });
      } else {
        // NATIVE
        try {
          const isLocal = APP_CONFIG.isLocalInference();
          let manipulated;
          let actualWidth, actualHeight;

          if (isLocal) {
            if (targetResolution && targetResolution.width > 0) {
              manipulated = await ImageManipulator.manipulateAsync(uri, [{ resize: { width: targetResolution.width } }], { format: ImageManipulator.SaveFormat.PNG });
            } else {
              const info = await ImageManipulator.manipulateAsync(uri, [], { format: ImageManipulator.SaveFormat.PNG });
              manipulated = { uri, width: info.width, height: info.height };
            }
          } else {
            manipulated = await ImageManipulator.manipulateAsync(uri, [{ resize: { width: 3024 } }], { format: ImageManipulator.SaveFormat.JPEG, compress: 0.85 });
          }

          actualWidth = manipulated.width;
          actualHeight = manipulated.height;
          const base64 = await FileSystem.readAsStringAsync(manipulated.uri, { encoding: 'base64' });
          return { base64, actualResolution: { width: actualWidth, height: actualHeight } };
        } catch (error) {
          console.warn('⚠️ [TestValidationCard] Native ImageManipulator failed:', error);
          const base64 = await FileSystem.readAsStringAsync(uri, { encoding: 'base64' });
          return { base64, actualResolution: { width: 0, height: 0 } }; // Dims will be handled by Image.getSize
        }
      }
    } catch (error) {
      console.error('Error converting image to base64:', error);
      throw error;
    }
  };


  const runValidation = async () => {
    // Guard against multiple simultaneous calls
    if (isValidationRunningRef.current || isProcessing) {
      console.warn('⚠️ [TestValidationCard] Validation already running, ignoring duplicate call');
      return;
    }

    if (!selectedImage || !trayType) {
      console.warn('⚠️ [TestValidationCard] Missing required fields:', {
        selectedImage: !!selectedImage,
        trayType: !!trayType,
      });
      Alert.alert('Error', 'Please select an image and enter tray type');
      return;
    }

    // Set guard immediately to prevent duplicate calls
    isValidationRunningRef.current = true;
    console.log('✅ [TestValidationCard] Starting validation...');
    setIsProcessing(true);
    setValidationError(null);
    setValidationResults(null);
    setProgress('0:00'); // Start at 0:00

    try {
      // Get auth token
      const stored = await authService.getStoredTokens();
      if (!stored || !stored.tokens?.accessToken) {
        throw new Error('Not authenticated. Please log in.');
      }

      // Get target resolution for testing
      const selectedResolution = TEST_RESOLUTIONS.find(r => r.value === testResolution);
      const targetResolution = selectedResolution && selectedResolution.value !== 'original'
        ? { width: selectedResolution.width, height: selectedResolution.height }
        : undefined;

      // Convert image to base64 with optional resolution testing
      console.log('🔄 [TestValidationCard] Converting image to base64...', {
        testResolution: testResolution,
        targetResolution: targetResolution,
      });
      const { base64: base64Image, actualResolution } = await imageToBase64(selectedImage, targetResolution);
      setActualTestResolution(actualResolution);
      console.log('✅ [TestValidationCard] Image converted:', {
        size: (base64Image.length * 3) / 4 / 1024 / 1024,
        resolution: `${actualResolution.width}x${actualResolution.height}`,
      });

      // Call validation service
      console.log('🔄 [TestValidationCard] Calling validation service...');
      const response = await validationService.runValidation({
        tray_type: trayType,
        level: level,
        image_data: base64Image,
        hardware_type: 'mobile',
      });

      console.log('✅ [TestValidationCard] Validation complete:', {
        detected: response.validation_results.detected_instruments?.length || 0,
        missing: response.validation_results.missing_instruments?.length || 0,
      });

      setValidationResults(response.validation_results);
      setProgress('10:10');
    } catch (error: any) {
      console.error('🔴 [TestValidationCard] Validation error:', error);

      // Handle token expiration
      if (error?.shouldRelogin || error?.status === 401 || error?.code === 'UNAUTHORIZED') {
        Alert.alert(
          'Session Expired',
          'Your session has expired. Please log in again.',
          [
            {
              text: 'OK',
              onPress: () => {
                // Navigate to login - the parent component should handle this
                // For now, just show the error
                setValidationError('Session expired. Please log in again.');
              },
            },
          ]
        );
        setValidationError('Session expired. Please log in again.');
        return;
      }

      // Create a more detailed error message
      let errorMessage = 'Validation failed';
      if (error?.status === 405) {
        errorMessage = 'Method Not Allowed (405). The endpoint may not accept POST requests.';
      } else if (error?.status === 404) {
        errorMessage = 'Endpoint not found (404). Check if the ML Lambda is deployed correctly.';
      } else if (error?.message) {
        errorMessage = error.message;
      } else if (error?.code) {
        errorMessage = `Error: ${error.code}`;
      }

      setValidationError(errorMessage);
      Alert.alert('Validation Error', errorMessage);
      setIsProcessing(false);
      isValidationRunningRef.current = false; // Clear guard
    }
  };

  const runOnDeviceInference = async () => {
    if (!selectedImage) return;

    setIsProcessing(true);
    setProgress('Loading Model...');
    try {
      await onnxService.loadModels();
      setProgress('Processing...');
      const results = await onnxService.runInference(selectedImage);
      console.log('📱 On-Device Results:', results);
      Alert.alert('On-Device Inference', `Success!\nDetected: ${results.raw_inference_stats.keypoints} Keypoints\nModel: ${results.raw_inference_stats.model}\n\n(Note: Using random noise input for deployment check)`);

      // Visualize "fake" results just to show flow works
      setValidationResults({
        raw_results: results.detected_instruments,
        image_dimensions: imageDimensions
      });
    } catch (e: any) {
      console.error(e);
      Alert.alert('On-Device Error', e.message);
    } finally {
      setIsProcessing(false);
      setProgress('');
    }
  };

  // REMOVED: Excessive render logging - was causing too much noise

  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <Text style={styles.cardTitle}>🧪 Test Validation</Text>
      </View>

      {/* Remove ScrollView - let parent page handle scrolling */}
      <View style={styles.cardBody}>
        {/* Pre-filled Tray Type Field */}
        <View style={styles.formGroup}>
          <Text style={styles.label}>Tray Type:</Text>
          <TextInput
            style={styles.input}
            value={trayType}
            onChangeText={setTrayType}
            placeholder="e.g., 6541-8-005;6541-8-105"
            autoCapitalize="none"
            autoCorrect={false}
          />
        </View>

        {/* Level Selector */}
        <View style={styles.formGroup}>
          <Text style={styles.label}>Level:</Text>
          <View style={styles.levelButtons}>
            {[0, 1, 2].map((lvl) => (
              <TouchableOpacity
                key={lvl}
                style={[
                  styles.levelButton,
                  level === lvl.toString() && styles.levelButtonSelected,
                ]}
                onPress={() => setLevel(lvl.toString())}
              >
                <Text
                  style={[
                    styles.levelButtonText,
                    level === lvl.toString() && styles.levelButtonTextSelected,
                  ]}
                >
                  Level {lvl}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Image Upload */}
        <View style={styles.formGroup}>
          <Text style={styles.label}>Test Image:</Text>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <TouchableOpacity
              style={[styles.imagePickerButton, { flex: 1 }]}
              onPress={pickImage}
            >
              <Text style={styles.imagePickerButtonText}>
                📁 Gallery
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.imagePickerButton, { flex: 1, backgroundColor: '#0D9488' }]}
              onPress={takePhoto}
            >
              <Text style={styles.imagePickerButtonText}>
                📸 Camera
              </Text>
            </TouchableOpacity>
          </View>

          {imageUri && (
            <View style={styles.imagePreview}>
              <Pressable
                onPress={handleImagePress}
                style={styles.imageContainer}
                onLayout={(e) => {
                  // Get container dimensions
                  const { width, height } = e.nativeEvent.layout;
                  if (width && height) {
                    setContainerDimensions({ width, height });
                    if (imageDimensions) {
                      calculateDisplayedLayout(width, height, imageDimensions.width, imageDimensions.height);
                    }
                  }
                }}
              >
                <Image
                  ref={imageRef}
                  source={{ uri: imageUri }}
                  style={styles.previewImage}
                  onLoad={(e) => {
                    // Get image dimensions from the event
                    // React Native: dimensions are in nativeEvent.source
                    // Web: dimensions might be in nativeEvent.source or we need to get from Image element
                    const source = (e.nativeEvent as any).source || {};
                    let width = source.width || (e.nativeEvent as any).width;
                    let height = source.height || (e.nativeEvent as any).height;

                    // Fallback: Try to get dimensions from the Image element itself (web)
                    if ((!width || !height) && Platform.OS === 'web') {
                      // For web, try to get from the ref or event target
                      if (imageRef.current) {
                        const img = imageRef.current as any;
                        if (img?.naturalWidth && img?.naturalHeight) {
                          width = img.naturalWidth;
                          height = img.naturalHeight;
                        } else if (img?.clientWidth && img?.clientHeight) {
                          width = img.clientWidth;
                          height = img.clientHeight;
                        }
                      }
                      // Also try event target
                      if ((!width || !height) && (e as any).target) {
                        const target = (e as any).target as any;
                        if (target?.naturalWidth && target?.naturalHeight) {
                          width = target.naturalWidth;
                          height = target.naturalHeight;
                        }
                      }
                    }

                    if (width && height) {
                      // Only update if dimensions actually changed (prevent infinite loops)
                      setImageDimensions(prev => {
                        if (prev && prev.width === width && prev.height === height) {
                          return prev; // No change
                        }
                        return { width, height };
                      });

                      // Recalculate displayed layout if we have container dimensions
                      // Use requestAnimationFrame to batch updates and prevent loops
                      if (containerDimensions) {
                        requestAnimationFrame(() => {
                          calculateDisplayedLayout(containerDimensions.width, containerDimensions.height, width, height);
                        });
                      }
                    }
                    // REMOVED: Dimension warning - not related to inference
                  }}
                  onError={(error) => {
                    console.error('Image load error:', error);
                  }}
                />
                {/* Guide Frame Overlay - Always visible when image is loaded */}
                {/* CRITICAL: Use backend-provided dimensions if available, otherwise use detected dimensions */}
                {(() => {
                  // Priority: backend dimensions > detected dimensions
                  const backendDims = validationResults?.image_dimensions;
                  const finalDims = backendDims || imageDimensions;

                  if (!finalDims || !displayedImageLayout) return null;

                  // Map results to PolygonData format for component
                  const polygons = (validationResults?.raw_results || []).map((r: any) => ({
                    points: r.normalised_polygon || [],
                    status: (r.setting?.empty || r.setting?.empty_box) ? 'empty' : (r.setting?.fitted ? 'detected' : 'missing'),
                    uuid: r.uuid || `slot-${r.slot_index}`,
                  }));

                  return (
                    <PolygonOverlay
                      polygons={polygons}
                      imageWidth={finalDims.width}
                      imageHeight={finalDims.height}
                      displayedLayout={displayedImageLayout}
                      containerStyle={styles.polygonOverlay}
                      showGuideFrame={true}
                    />
                  );
                })()}
                {/* Debug: Show polygon count even if empty */}
                {(!validationResults?.raw_results || validationResults.raw_results.length === 0) && validationResults && (
                  <View style={styles.debugOverlay}>
                    <Text style={styles.debugText}>
                      No polygons in results (0 slots detected)
                    </Text>
                  </View>
                )}
              </Pressable>
              <Text style={styles.imageName} numberOfLines={1}>
                Image selected {validationResults?.raw_results && (` • ${validationResults.raw_results.length} slots`)} (Tap or Pinch to zoom)
              </Text>
            </View>
          )}
        </View>

        {/* Action Buttons */}
        <View style={styles.buttonGroup}>

          <Pressable
            style={({ pressed }) => [
              styles.button,
              styles.buttonSuccess,
              (!selectedImage || !trayType || isProcessing) && styles.buttonDisabled,
              pressed && { opacity: 0.7 }
            ]}
            onPress={(e) => {
              // Prevent event bubbling and default behavior
              e?.preventDefault?.();
              e?.stopPropagation?.();

              if (!selectedImage || !trayType || isProcessing || isValidationRunningRef.current) {
                if (!selectedImage || !trayType) {
                  Alert.alert('Cannot Validate', `Missing: ${!selectedImage ? 'Image ' : ''}${!trayType ? 'Tray Type' : ''}`);
                }
                return;
              }

              runValidation();
            }}
            disabled={!selectedImage || !trayType || isProcessing}
          >
            <Text style={styles.buttonText}>
              ✅ Validate {(!selectedImage || !trayType || isProcessing) ? '(Disabled)' : ''}
            </Text>
          </Pressable>

          {/* ⚡️ ON-DEVICE INFERENCE BUTTON */}
          <Pressable
            style={({ pressed }) => [
              styles.button,
              { backgroundColor: '#9333EA', marginTop: 12 }, // Purple
              (!selectedImage) && styles.buttonDisabled,
              pressed && { opacity: 0.7 }
            ]}
            onPress={runOnDeviceInference}
            disabled={!selectedImage || isProcessing}
          >
            <Text style={styles.buttonText}>
              ⚡️ Run On-Device (ONNX)
            </Text>
          </Pressable>
        </View>

        {/* Results Card */}
        {validationResults && (
          <View style={styles.resultsCard}>
            <Text style={styles.resultsTitle}>Validation Results</Text>

            {isProcessing ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color="#9333EA" />
                <Text style={styles.loadingText}>Processing... {progress}</Text>
              </View>
            ) : validationError ? (
              <View style={styles.errorContainer}>
                <Text style={styles.errorText}>❌ Error: {validationError}</Text>
              </View>
            ) : (
              <View style={styles.resultsContent}>
                <View style={styles.resultSummary}>
                  <Text style={styles.resultSummaryText}>
                    <Text style={styles.resultSummaryLabel}>Status:</Text> Completed
                  </Text>
                  {actualTestResolution && (
                    <Text style={styles.resultSummaryText}>
                      <Text style={styles.resultSummaryLabel}>Test Resolution:</Text> {actualTestResolution.width}×{actualTestResolution.height}
                    </Text>
                  )}
                  {validationResults.detected_instruments && (
                    <Text style={styles.resultSummaryText}>
                      <Text style={styles.resultSummaryLabel}>Detected Instruments:</Text>{' '}
                      {validationResults.detected_instruments.length}
                    </Text>
                  )}
                  {validationResults.missing_instruments && (
                    <Text style={styles.resultSummaryText}>
                      <Text style={styles.resultSummaryLabel}>Missing Instruments:</Text>{' '}
                      {validationResults.missing_instruments.length}
                    </Text>
                  )}
                </View>

                {/* ✅ ERROR ANALYSIS DASHBOARD */}
                {validationResults.raw_results && validationResults.raw_results.length > 0 && (
                  <View style={styles.analysisDashboard}>
                    <Text style={styles.analysisTitle}>📊 Accuracy Analysis</Text>
                    <View style={styles.analysisGrid}>
                      {/* Status breakdown */}
                      <View style={styles.analysisCard}>
                        <Text style={styles.analysisCardTitle}>Status</Text>
                        <Text style={styles.analysisStatFull}>
                          ✅ Full: {validationResults.raw_results.filter((r: any) => r.setting?.fitted).length}
                        </Text>
                        <Text style={styles.analysisStatEmpty}>
                          ⬜ Empty: {validationResults.raw_results.filter((r: any) => r.setting?.empty).length}
                        </Text>
                        <Text style={styles.analysisStatWrong}>
                          ❌ Wrong: {validationResults.raw_results.filter((r: any) => !r.setting?.fitted && !r.setting?.empty).length}
                        </Text>
                      </View>

                      {/* Confidence breakdown */}
                      <View style={styles.analysisCard}>
                        <Text style={styles.analysisCardTitle}>Confidence</Text>
                        <Text style={styles.analysisStatHigh}>
                          🟢 High: {validationResults.raw_results.filter((r: any) => (r.confidence || 0) >= 0.7).length}
                        </Text>
                        <Text style={styles.analysisStatMedium}>
                          🟡 Medium: {validationResults.raw_results.filter((r: any) => (r.confidence || 0) >= 0.4 && (r.confidence || 0) < 0.7).length}
                        </Text>
                        <Text style={styles.analysisStatLow}>
                          🔴 Low: {validationResults.raw_results.filter((r: any) => (r.confidence || 0) < 0.4).length}
                        </Text>
                      </View>

                      {/* Feature types */}
                      <View style={styles.analysisCard}>
                        <Text style={styles.analysisCardTitle}>Features</Text>
                        {(() => {
                          const featureTypes: { [key: string]: number } = {};
                          validationResults.raw_results.forEach((r: any) => {
                            const ft = r.feature_type || 'unknown';
                            featureTypes[ft] = (featureTypes[ft] || 0) + 1;
                          });
                          return Object.entries(featureTypes).map(([ft, count]) => (
                            <Text key={ft} style={styles.analysisFeatureType}>
                              {ft}: {count}
                            </Text>
                          ));
                        })()}
                      </View>

                      {/* Average metrics */}
                      <View style={styles.analysisCard}>
                        <Text style={styles.analysisCardTitle}>Averages</Text>
                        <Text style={styles.analysisMetric}>
                          Sim: {(validationResults.raw_results.reduce((sum: number, r: any) => sum + (r.sim_ratio || 0), 0) / validationResults.raw_results.length * 100).toFixed(1)}%
                        </Text>
                        <Text style={styles.analysisMetric}>
                          Conf: {(validationResults.raw_results.reduce((sum: number, r: any) => sum + (r.confidence || 0), 0) / validationResults.raw_results.length * 100).toFixed(1)}%
                        </Text>
                        <Text style={styles.analysisMetric}>
                          Thr: {(validationResults.raw_results.reduce((sum: number, r: any) => sum + (r.threshold || 0), 0) / validationResults.raw_results.length * 100).toFixed(1)}%
                        </Text>
                      </View>
                    </View>

                    {/* Problem slots */}
                    {validationResults.raw_results.filter((r: any) => r.low_confidence).length > 0 && (
                      <View style={styles.problemSlots}>
                        <Text style={styles.problemSlotsTitle}>⚠️ Low Confidence Slots:</Text>
                        <Text style={styles.problemSlotsList}>
                          {validationResults.raw_results
                            .filter((r: any) => r.low_confidence)
                            .map((r: any) => `#${r.slot_index + 1}`)
                            .join(', ')}
                        </Text>
                      </View>
                    )}
                  </View>
                )}

                {validationResults.raw_results && validationResults.raw_results.length > 0 && (
                  <View style={styles.resultsList}>
                    {validationResults.raw_results.map((result: any, index: number) => (
                      <View key={index} style={styles.resultItem}>
                        <View style={styles.slotHeader}>
                          <Text style={styles.slotIndex}>Slot {result.slot_index + 1}:</Text>
                          <View
                            style={[
                              styles.statusBadge,
                              result.setting?.empty
                                ? styles.statusEmpty
                                : result.setting?.fitted
                                  ? styles.statusFilled
                                  : styles.statusWrong,
                            ]}
                          >
                            <Text style={styles.statusText}>
                              {result.setting?.empty
                                ? 'Empty'
                                : result.setting?.fitted
                                  ? 'Fitted'
                                  : 'Wrong'}
                            </Text>
                          </View>
                          {/* ✅ Low confidence warning */}
                          {result.low_confidence && (
                            <Text style={styles.lowConfidenceBadge}>⚠️ Low</Text>
                          )}
                          {result.uncertain && !result.low_confidence && (
                            <Text style={styles.uncertainBadge}>❓</Text>
                          )}
                        </View>
                        {/* Similarity Scores */}
                        {(result.sim_ratio !== undefined || result.base_sim !== undefined) && (
                          <View style={styles.simScores}>
                            {result.feature_type && (
                              <Text style={[styles.simScoreText, styles.featureType]}>
                                {result.feature_type}
                              </Text>
                            )}
                            <Text style={styles.simScoreText}>
                              <Text style={styles.simScoreLabel}>Sim: </Text>
                              {result.base_sim !== undefined
                                ? (result.base_sim * 100).toFixed(1)
                                : (result.sim_ratio * result.threshold * 100).toFixed(1)}%
                              {(result.px_sim !== undefined && result.feat_sim !== undefined && (result.px_sim > 0 || result.feat_sim > 0)) && (
                                <Text style={{ fontSize: 10, color: '#666' }}>
                                  {' '}(Px: {(result.px_sim * 100).toFixed(0)}%, Feat: {(result.feat_sim * 100).toFixed(0)}%)
                                </Text>
                              )}
                            </Text>
                            <Text style={styles.simScoreText}>
                              <Text style={styles.simScoreLabel}>Thr: </Text>
                              {result.threshold !== undefined ? (result.threshold * 100).toFixed(1) : '?'}%
                            </Text>
                            <Text style={[
                              styles.simScoreText,
                              (result.base_sim !== undefined ? result.base_sim : result.sim_ratio * result.threshold) >= result.threshold
                                ? styles.simPass
                                : styles.simFail
                            ]}>
                              {(result.base_sim !== undefined ? result.base_sim : result.sim_ratio * result.threshold) >= result.threshold ? '✓' : '✗'}
                            </Text>
                            {/* ✅ Confidence Score */}
                            {result.confidence !== undefined && (
                              <Text style={[
                                styles.simScoreText,
                                styles.confidenceBadge,
                                result.confidence >= 0.7 ? styles.confidenceHigh :
                                  result.confidence >= 0.4 ? styles.confidenceMedium : styles.confidenceLow
                              ]}>
                                {(result.confidence * 100).toFixed(0)}%
                              </Text>
                            )}
                          </View>
                        )}
                        {result.uuid && (
                          <Text style={styles.uuid} numberOfLines={1}>
                            {result.uuid}
                          </Text>
                        )}
                      </View>
                    ))}
                  </View>
                )}
              </View>
            )}
          </View>
        )}

        {/* MOCK Unified Processing Overlay (matches CameraScreen) */}
        {isProcessing && (
          <View style={styles.processingOverlay}>
            <ActivityIndicator size="large" color="#ffffff" />
            <Text style={styles.processingText}>Processing image...</Text>
            <Text style={styles.processingSubtext}>{progress || 'Please wait'}</Text>
          </View>
        )}

        {/* Zoom Modal */}
        <Modal
          visible={isZoomed}
          transparent={true}
          animationType="fade"
          onRequestClose={() => setIsZoomed(false)}
        >
          <View style={styles.modalContainer}>
            <TouchableOpacity
              style={styles.modalCloseButton}
              onPress={() => setIsZoomed(false)}
            >
              <Text style={styles.modalCloseText}>✕ Close</Text>
            </TouchableOpacity>

            <View
              style={styles.modalContent}
              onLayout={(e) => {
                const { width, height } = e.nativeEvent.layout;
                // Only recalculate if we have valid dimensions
                if (imageDimensions && width > 0 && height > 0) {
                  // Calculate layout for zoomed view
                  const imgAspect = imageDimensions.width / imageDimensions.height;
                  const containerAspect = width / height;

                  let displayedWidth, displayedHeight, offsetX = 0, offsetY = 0;

                  if (imgAspect > containerAspect) {
                    displayedWidth = width;
                    displayedHeight = width / imgAspect;
                    offsetY = (height - displayedHeight) / 2;
                  } else {
                    displayedHeight = height;
                    displayedWidth = height * imgAspect;
                    offsetX = (width - displayedWidth) / 2;
                  }

                  setZoomLayout({ x: offsetX, y: offsetY, width: displayedWidth, height: displayedHeight });
                }
              }}
            >
              <ScrollView
                maximumZoomScale={5}
                minimumZoomScale={1}
                showsHorizontalScrollIndicator={false}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ width: '100%', height: '100%' }}
                centerContent={true}
              >
                {imageUri && (
                  <>
                    <Image
                      source={{ uri: imageUri }}
                      style={styles.modalImage}
                      resizeMode="contain"
                    />

                    {validationResults && zoomLayout && (
                      (() => {
                        const finalDims = validationResults.image_dimensions || imageDimensions || { width: 1, height: 1 };
                        // Ensure raw_results is an array
                        const rawResults = Array.isArray(validationResults.raw_results) ? validationResults.raw_results : [];

                        const polygons = rawResults.map((r: any) => ({
                          points: r.normalised_polygon || [],
                          status: (r.setting?.empty || r.setting?.empty_box) ? 'empty' : (r.setting?.fitted ? 'detected' : 'missing'),
                          uuid: r.uuid || `slot-${r.slot_index}`,
                        }));
                        return (
                          <PolygonOverlay
                            polygons={polygons}
                            imageWidth={finalDims.width}
                            imageHeight={finalDims.height}
                            displayedLayout={zoomLayout}
                            containerStyle={styles.polygonOverlay}
                            showGuideFrame={true}
                          />
                        );
                      })()
                    )}
                  </>
                )}
              </ScrollView>
            </View>
          </View>
        </Modal>

      </View>
    </View >
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    margin: 16,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    // Remove maxHeight and overflow constraints - let parent page handle scrolling
  },
  cardHeader: {
    backgroundColor: '#F3E8FF',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E9D5FF',
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#9333EA',
  },
  cardBody: {
    padding: 16,
    paddingBottom: 20, // Padding at bottom
  },
  formGroup: {
    marginBottom: 16,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
    marginBottom: 8,
  },
  input: {
    backgroundColor: '#f5f5f5',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    fontSize: 16,
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  levelButtons: {
    flexDirection: 'row',
    gap: 8,
  },
  levelButton: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: '#f5f5f5',
    borderWidth: 1,
    borderColor: '#e0e0e0',
    alignItems: 'center',
  },
  levelButtonSelected: {
    backgroundColor: '#9333EA',
    borderColor: '#9333EA',
  },
  levelButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
  },
  levelButtonTextSelected: {
    color: '#fff',
  },
  resolutionSelector: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 8,
  },
  resolutionButton: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 6,
    backgroundColor: '#f5f5f5',
    borderWidth: 1,
    borderColor: '#e0e0e0',
    marginRight: 8,
    marginBottom: 8,
  },
  resolutionButtonSelected: {
    backgroundColor: '#9333EA',
    borderColor: '#9333EA',
  },
  resolutionButtonText: {
    fontSize: 12,
    fontWeight: '500',
    color: '#333',
  },
  resolutionButtonTextSelected: {
    color: '#fff',
  },
  resolutionInfo: {
    fontSize: 12,
    color: '#666',
    fontStyle: 'italic',
    marginTop: 4,
  },
  imagePickerButton: {
    backgroundColor: '#9333EA',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignItems: 'center',
    marginBottom: 12,
  },
  imagePickerButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  imagePreview: {
    alignItems: 'center',
    marginTop: 8,
    width: '100%',
  },
  imageContainer: {
    position: 'relative',
    width: '100%',
    ...(Platform.OS === 'web' ? {
      maxWidth: '95vw' as any, // Even larger for web debugging
      minHeight: 600,
      maxHeight: '80vh' as any, // Limit height so it doesn't take entire screen
    } : {
      maxWidth: 600,
    }),
    aspectRatio: 1.5, // Maintain aspect ratio (5472/3648 ≈ 1.5)
    marginBottom: 8,
    borderRadius: 8,
    overflow: 'visible', // Changed to 'visible' so polygons can extend if needed
    backgroundColor: '#f0f0f0',
    borderWidth: 2,
    borderColor: '#e0e0e0',
    ...(Platform.OS === 'web' ? {
      boxShadow: '0 4px 6px rgba(0, 0, 0, 0.1)',
    } : {}),
  },
  previewImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'contain', // Changed from 'cover' to 'contain' to show full image
    borderRadius: 6,
  },
  polygonOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
    zIndex: 10,
  },
  debugOverlay: {
    position: 'absolute',
    top: 10,
    left: 10,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    padding: 8,
    borderRadius: 4,
    zIndex: 20,
  },
  debugText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
  polygonCount: {
    color: '#9333EA',
    fontWeight: '600',
  },
  imageName: {
    fontSize: 12,
    color: '#666',
  },
  buttonGroup: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  button: {
    flex: 1,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignItems: 'center',
  },
  buttonPrimary: {
    backgroundColor: '#9333EA',
  },
  buttonSuccess: {
    backgroundColor: '#10b981',
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  resultsCard: {
    marginTop: 20,
    padding: 16,
    backgroundColor: '#f9fafb',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  resultsTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#333',
    marginBottom: 12,
  },
  loadingContainer: {
    alignItems: 'center',
    padding: 20,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: '#9333EA',
    fontWeight: '600',
  },
  errorContainer: {
    padding: 12,
    backgroundColor: '#fee2e2',
    borderRadius: 8,
  },
  errorText: {
    color: '#ef4444',
    fontSize: 14,
  },
  resultsContent: {
    marginTop: 8,
  },
  resultSummary: {
    marginBottom: 16,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
  },
  resultSummaryText: {
    fontSize: 14,
    color: '#666',
    marginBottom: 4,
  },
  resultSummaryLabel: {
    fontWeight: '700',
    color: '#333',
  },
  resultsList: {
    // Remove maxHeight - let parent page handle scrolling
  },
  resultItem: {
    flexDirection: 'column',
    padding: 12,
    marginBottom: 8,
    backgroundColor: '#fff',
    borderRadius: 8,
    gap: 4,
  },
  slotHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  slotIndex: {
    fontSize: 14,
    fontWeight: '600',
    color: '#9333EA',
    minWidth: 60,
  },
  statusBadge: {
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 4,
  },
  statusEmpty: {
    backgroundColor: '#fee2e2',
  },
  statusFilled: {
    backgroundColor: '#d1fae5',
  },
  statusWrong: {
    backgroundColor: '#fee2e2', // Red background for wrong (same as empty)
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#333',
  },
  simScores: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 4,
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: '#f3f4f6',
  },
  simScoreText: {
    fontSize: 11,
    color: '#666',
  },
  simScoreLabel: {
    fontWeight: '600',
    color: '#9333EA',
  },
  featureType: {
    backgroundColor: '#f3e8ff',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    color: '#7c3aed',
    fontWeight: '600',
    fontSize: 10,
  },
  simPass: {
    color: '#10b981',
    fontWeight: '700',
    fontSize: 14,
  },
  simFail: {
    color: '#ef4444',
    fontWeight: '700',
    fontSize: 14,
  },
  confidenceBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    fontWeight: '700',
    fontSize: 10,
    marginLeft: 4,
  },
  confidenceHigh: {
    backgroundColor: '#d1fae5',
    color: '#065f46',
  },
  confidenceMedium: {
    backgroundColor: '#fef3c7',
    color: '#92400e',
  },
  confidenceLow: {
    backgroundColor: '#fee2e2',
    color: '#991b1b',
  },
  lowConfidenceBadge: {
    backgroundColor: '#fef3c7',
    color: '#92400e',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    fontSize: 10,
    fontWeight: '700',
    marginLeft: 4,
  },
  uncertainBadge: {
    paddingHorizontal: 4,
    fontSize: 12,
    marginLeft: 2,
  },
  // ✅ Error Analysis Dashboard styles
  analysisDashboard: {
    marginTop: 16,
    padding: 12,
    backgroundColor: '#f9fafb',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  analysisTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#374151',
    marginBottom: 12,
  },
  analysisGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  analysisCard: {
    flex: 1,
    minWidth: '45%',
    backgroundColor: '#fff',
    padding: 10,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  analysisCardTitle: {
    fontSize: 11,
    fontWeight: '600',
    color: '#6b7280',
    marginBottom: 6,
    textTransform: 'uppercase',
  },
  analysisStatFull: {
    fontSize: 12,
    color: '#059669',
    marginBottom: 2,
  },
  analysisStatEmpty: {
    fontSize: 12,
    color: '#6b7280',
    marginBottom: 2,
  },
  analysisStatWrong: {
    fontSize: 12,
    color: '#dc2626',
    marginBottom: 2,
  },
  analysisStatHigh: {
    fontSize: 12,
    color: '#059669',
    marginBottom: 2,
  },
  analysisStatMedium: {
    fontSize: 12,
    color: '#d97706',
    marginBottom: 2,
  },
  analysisStatLow: {
    fontSize: 12,
    color: '#dc2626',
    marginBottom: 2,
  },
  analysisFeatureType: {
    fontSize: 11,
    color: '#7c3aed',
    marginBottom: 2,
  },
  analysisMetric: {
    fontSize: 12,
    color: '#374151',
    marginBottom: 2,
  },
  problemSlots: {
    marginTop: 12,
    padding: 10,
    backgroundColor: '#fef3c7',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#fbbf24',
  },
  problemSlotsTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#92400e',
    marginBottom: 4,
  },
  problemSlotsList: {
    fontSize: 12,
    color: '#92400e',
  },
  uuid: {
    fontSize: 12,
    color: '#666',
    fontFamily: 'monospace',
    marginTop: 4,
  },
  resultsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  mockBadge: {
    backgroundColor: '#fef3c7',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#fbbf24',
  },
  mockBadgeText: {
    color: '#92400e',
    fontSize: 10,
    fontWeight: '800',
  },
  mockNote: {
    fontSize: 11,
    color: '#666',
    fontStyle: 'italic',
    marginBottom: 16,
    padding: 8,
    backgroundColor: '#fff',
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  // Unified Processing Overlay Styles
  processingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 100, // Ensure it covers everything
    borderRadius: 12, // Match card radius
  },
  processingText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
    marginTop: 16,
  },
  processingSubtext: {
    color: 'rgba(255, 255, 255, 0.8)',
    fontSize: 14,
    marginTop: 8,
  },
  modalContainer: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.95)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    width: '100%',
    height: '100%',
    flex: 1,
  },
  modalImage: {
    width: '100%',
    height: '100%',
  },
  modalCloseButton: {
    position: 'absolute',
    top: 50,
    right: 20,
    zIndex: 200,
    padding: 10,
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: 8,
  },
  modalCloseText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 16,
  },
});
