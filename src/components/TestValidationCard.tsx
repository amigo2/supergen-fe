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
  Switch,
  Dimensions,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import * as FileSystem from 'expo-file-system/legacy';
import Svg, { Polygon, Path, Text as SvgText, TSpan, Rect, G } from 'react-native-svg';
import { validationService } from '../services/validationService';
import { authService } from '../services/authService';
import { onnxService, ExtractedFeatures } from '../services/OnnxInferenceService';
import { HomographyEstimator, Point } from '../utils/HomographyEstimator';
import { APP_CONFIG } from '../utils/config';
import { trayService } from '../services/trayService';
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

interface ValidationResultItem {
  slot_index: number;
  setting?: {
    empty?: boolean;
    fitted?: boolean;
    empty_box?: boolean;
  };
  confidence?: number;
  low_confidence?: boolean;
  uncertain?: boolean;
  sim_ratio?: number;
  base_sim?: number;
  threshold?: number;
  feature_type?: string;
  px_sim?: number;
  feat_sim?: number;
  uuid?: string;
  status?: string;
  normalised_polygon?: [number, number][];
  alignment?: {
    quality_valid: boolean;
    homography: any;
  };
}

interface ValidationResults {
  detected_instruments?: any[];
  missing_instruments?: any[];
  raw_results?: ValidationResultItem[];
  image_dimensions?: { width: number; height: number } | null;
  template_polygons?: [number, number][][];
  metrics?: { processing_time_ms: number };
}

export default function TestValidationCard({ selectedClient }: TestValidationCardProps) {
  const [trayType, setTrayType] = useState('6541-8-005;6541-8-105');
  const [level, setLevel] = useState('1');
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState('');
  const [validationResults, setValidationResults] = useState<ValidationResults | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [imageDimensions, setImageDimensions] = useState<{ width: number; height: number } | null>(null);
  const [containerDimensions, setContainerDimensions] = useState<{ width: number; height: number } | null>(null);
  const [displayedImageLayout, setDisplayedImageLayout] = useState<{ x: number; y: number; width: number; height: number } | null>(null);
  const [hoveredPolygonIndex, setHoveredPolygonIndex] = useState<number | null>(null);
  const [testResolution, setTestResolution] = useState<string>('original');
  const [actualTestResolution, setActualTestResolution] = useState<{ width: number; height: number } | null>(null);
  const [showRawResults, setShowRawResults] = useState(false);
  const [bunkerMode, setBunkerMode] = useState(false);
  const [inferenceTime, setInferenceTime] = useState<number | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [imageSource, setImageSource] = useState<'gallery' | 'camera'>('gallery');
  const [syncedTemplate, setSyncedTemplate] = useState<{
    imageUri: string | null;
    polygons: number[][][] | null;
    trayType: string | null;
    level: string | null;
  }>({ imageUri: null, polygons: null, trayType: null, level: null });

  // Zoom Modal State
  const [isZoomed, setIsZoomed] = useState(false);
  const [zoomLayout, setZoomLayout] = useState<{ x: number; y: number; width: number; height: number } | null>(null);

  const [referenceFeatures, setReferenceFeatures] = useState<any>(null);

  // SuperGen Toggle
  const [useSuperGen, setUseSuperGen] = useState(false);

  const imageRef = React.useRef<any>(null);
  const router = useRouter();
  const reduxImageUri = useAppSelector((state) => state.validation.imageUri);
  const isValidationRunningRef = React.useRef<boolean>(false);
  const lastValidatedImageRef = React.useRef<string | null>(null);

  // Manual reset function in case state gets stuck
  const resetValidationState = React.useCallback(() => {
    console.log('🔄 [TestValidationCard] Manually resetting validation state');
    isValidationRunningRef.current = false;
    setIsProcessing(false);
    setValidationError(null);
  }, []);

  const handleImagePress = () => {
    if (imageUri) {
      // Reset zoom layout when opening modal to ensure proper centering
      setZoomLayout(null);
      setIsZoomed(true);
    }
  };

  // Recalculate zoom layout when validation results change or modal opens
  React.useEffect(() => {
    if (isZoomed && imageUri) {
      // Force recalculation when modal is visible and we have results
      setZoomLayout(null);
    }
  }, [isZoomed, validationResults?.image_dimensions, imageDimensions]);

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
      // Reset layout calculations for new image
      setDisplayedImageLayout(null);
      setZoomLayout(null);
      // Clear last validated image reference when syncing new image
      lastValidatedImageRef.current = null;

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

  // ✅ NEW: Robustly trigger layout calculation whenever dimensions change
  // This handles the race condition where onLayout might fire before onLoad or vice versa
  React.useEffect(() => {
    if (containerDimensions && imageDimensions?.width && imageDimensions?.height) {
      // Use requestAnimationFrame to ensure we're not inside a render cycle
      requestAnimationFrame(() => {
        calculateDisplayedLayout(
          containerDimensions.width,
          containerDimensions.height,
          imageDimensions.width,
          imageDimensions.height
        );
      });
    }
  }, [containerDimensions, imageDimensions, calculateDisplayedLayout]);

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
        setImageSource('gallery');
        // Reset layout calculations for new image
        setDisplayedImageLayout(null);
        setZoomLayout(null);
      }
    } catch (error) {
      console.error('Error picking image:', error);
      Alert.alert('Error', 'Failed to pick image');
    }
  };

  const takePhoto = async () => {
    setImageSource('camera');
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

          // Force a maximum resolution even for local to avoid OOM
          const MAX_MOBILE_RES = 3024;

          if (targetResolution && targetResolution.width > 0) {
            console.log(`✅ [TestValidationCard] Resizing (Native) to target: ${targetResolution.width}`);
            manipulated = await ImageManipulator.manipulateAsync(uri, [{ resize: { width: targetResolution.width } }], { format: ImageManipulator.SaveFormat.JPEG, compress: 1.0 });
          } else {
            // Check original size
            const info = await ImageManipulator.manipulateAsync(uri, [], { format: ImageManipulator.SaveFormat.JPEG, compress: 1.0 });
            if (info.width > MAX_MOBILE_RES) {
              console.log(`⚠️ [TestValidationCard] Original image too large (${info.width}px), capping at ${MAX_MOBILE_RES}px for stability`);
              manipulated = await ImageManipulator.manipulateAsync(uri, [{ resize: { width: MAX_MOBILE_RES } }], { format: ImageManipulator.SaveFormat.JPEG, compress: 0.95 });
            } else {
              manipulated = info;
            }
          }

          actualWidth = manipulated.width;
          actualHeight = manipulated.height;
          console.log(`✅ [TestValidationCard] Image ready: ${actualWidth}x${actualHeight}. Reading bits...`);
          const base64 = await FileSystem.readAsStringAsync(manipulated.uri, { encoding: 'base64' });
          console.log(`✅ [TestValidationCard] Base64 created (Length: ${Math.round(base64.length / 1024)} KB)`);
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
      console.warn('⚠️ [TestValidationCard] Validation already running, ignoring duplicate call', {
        isValidationRunningRef: isValidationRunningRef.current,
        isProcessing: isProcessing,
      });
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

    // Check if we're trying to validate the same image again
    if (lastValidatedImageRef.current === selectedImage && validationResults) {
      // Use a promise-based alert to handle user choice
      const shouldProceed = await new Promise<boolean>((resolve) => {
        Alert.alert(
          'Re-validate Image?',
          'This image has already been validated. Re-validating the same image may cause backend issues. Please select a new image for best results.',
          [
            {
              text: 'Cancel',
              style: 'cancel',
              onPress: () => resolve(false),
            },
            {
              text: 'Select New Image',
              style: 'default',
              onPress: () => {
                // Clear current image to force user to select a new one
                setSelectedImage(null);
                setImageUri(null);
                setValidationResults(null);
                lastValidatedImageRef.current = null;
                resolve(false);
              },
            },
            {
              text: 'Re-validate Anyway',
              style: 'destructive',
              onPress: () => {
                // Clear previous results and allow re-validation
                setValidationResults(null);
                setValidationError(null);
                resolve(true);
              },
            },
          ],
          {
            cancelable: true,
            onDismiss: () => resolve(false),
          }
        );
      });

      // If user chose to select new image, cancel, or dismissed, don't proceed
      if (!shouldProceed) {
        return;
      }
      // If user chose to re-validate, continue below
    }

    // Set guard immediately to prevent duplicate calls
    isValidationRunningRef.current = true;
    const startTime = Date.now();
    console.log('✅ [TestValidationCard] Starting validation...', {
      trayType,
      level,
      hasImage: !!selectedImage,
      useSuperGen,
      imageUri: selectedImage?.substring(0, 50) + '...',
    });
    setIsProcessing(true);
    setValidationError(null);
    setValidationResults(null);
    setProgress('0:00'); // Start at 0:00
    setInferenceTime(null);

    // Track which image we're validating
    lastValidatedImageRef.current = selectedImage;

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
        feature_flags: {
          use_supergen: useSuperGen
        }
      });

      const endTime = Date.now();
      const elapsedMs = endTime - startTime;
      const elapsedSeconds = (elapsedMs / 1000).toFixed(2);
      setInferenceTime(elapsedMs);

      console.log('✅ [TestValidationCard] Validation complete:', {
        detected: response.validation_results.detected_instruments?.length || 0,
        missing: response.validation_results.missing_instruments?.length || 0,
        inferenceTime: `${elapsedSeconds}s`,
      });

      setValidationResults(response.validation_results);
      setProgress('10:10');

      // Reset zoom layout when new results arrive to ensure proper centering
      if (isZoomed) {
        setZoomLayout(null);
      }
      // State will be reset in finally block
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
        // Don't return here - let finally block clean up state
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
    } finally {
      // ALWAYS reset state, even if there was an error
      setIsProcessing(false);
      isValidationRunningRef.current = false; // Clear guard
      console.log('✅ [TestValidationCard] Validation state reset (guard cleared)');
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
      console.log('📱 On-Device Inference Summary:', {
        detected_count: results.detected_instruments?.length,
        stats: results.raw_inference_stats
      });

      // Visualize raw results (keypoints as boxes) - User liked this "champion" view
      setValidationResults({
        raw_results: results.detected_instruments,
        image_dimensions: { width: 1024, height: 768 } // SuperPoint grid size
      });
    } catch (e: any) {
      console.error(e);
      Alert.alert('On-Device Error', e.message);
    } finally {
      setIsProcessing(false);
      setProgress('');
    }
  };

  const onSyncTemplate = async () => {
    if (!trayType || !level) {
      Alert.alert('Error', 'Please enter Tray Type and select a Level.');
      return;
    }

    setIsSyncing(true);
    setProgress('Syncing...');
    try {
      const stored = await authService.getStoredTokens();
      const currentClient = selectedClient || 'mayo'; // Fallback

      console.log('🔄 [Bunker] Syncing polygons...');
      const polygons = await trayService.getTrayPolygons(currentClient, trayType, level);

      // We also need the reference image for this tray/level
      console.log('🔄 [Bunker] Fetching tray details...');
      const searchRes = await trayService.searchTrays(currentClient, trayType);
      const tray = searchRes.trays.find(t => t.id === trayType || t.type === trayType);

      if (!tray) {
        throw new Error(`Tray ${trayType} not found in official catalog.`);
      }

      // Try to find reference path for this level
      let refPath = tray.reference_path;
      if (tray.levels && tray.levels[level]) {
        refPath = tray.levels[level].reference_path || tray.levels[level].reference || refPath;
      }

      if (!refPath) {
        console.warn(`⚠️ [Bunker] No reference path in metadata for ${trayType} L${level}. Attempting backend download anyway (relying on local fallback)...`);
      }

      // Convert S3 path or relative path to a full URL if needed
      // Assuming refPath is either a full URL or a relative path from a base URL
      // 2. DOWNLOAD REFERENCE IMAGE
      // The backend has a dedicated endpoint that returns a pre-signed S3 URL:
      // GET /api/v2/images/tray/{tray_type}/level/{level}

      const imageInfoUrl = `${APP_CONFIG.apiBaseUrl}/api/v2/images/tray/${encodeURIComponent(trayType || '6541-8-005')}/level/${level}`;
      console.log('🔄 [Bunker] Fetching presigned image URL from:', imageInfoUrl);

      // Fetch the presigned URL from the backend
      const urlResponse = await fetch(imageInfoUrl, {
        headers: {
          Authorization: `Bearer ${stored?.tokens?.accessToken}`,
          'Content-Type': 'application/json'
        }
      });

      if (!urlResponse.ok) {
        throw new Error(`Failed to get image URL: ${urlResponse.status} ${urlResponse.statusText}`);
      }

      let signedS3Url = '';
      let downloadHeaders = {};

      const contentType = urlResponse.headers.get('content-type');
      if (contentType && contentType.includes('image')) {
        // LOCAL FALLBACK CASE: The backend returned the image directly (FileResponse)
        // So the "Info URL" IS the download URL.
        console.log('🔄 [Bunker] Backend returned direct image (Local Mode)');
        signedS3Url = imageInfoUrl;
        // We MUST pass auth headers because this is hitting our protected backend
        downloadHeaders = {
          Authorization: `Bearer ${stored?.tokens?.accessToken}`
        };
      } else {
        // STANDARD S3 CASE: The backend returned a JSON wrapper with the S3 URL
        const urlData = await urlResponse.json();
        signedS3Url = urlData.url;
        // S3 Signed URLs usually embed auth in query params; adding Auth header might break it or be ignored.
        // Best to leave headers empty for S3 unless we know otherwise.
      }

      if (!signedS3Url) {
        throw new Error('Backend returned no image URL');
      }

      console.log('🔄 [Bunker] Downloading content from:', signedS3Url);

      let localImageUri = '';

      if (Platform.OS === 'web') {
        // WEB FALLBACK: Download to Blob/Memory (FileSystem not available)
        console.log('🌍 [Bunker] Web Mode: Downloading to Blob...');
        const imgResp = await fetch(signedS3Url, { headers: downloadHeaders });
        if (!imgResp.ok) throw new Error('Failed to fetch image blob');
        const blob = await imgResp.blob();
        localImageUri = URL.createObjectURL(blob);
        console.log('✅ [Bunker] Web Synced to ObjectURL:', localImageUri);
      } else {
        // NATIVE: Use FileSystem
        localImageUri = `${FileSystem.documentDirectory}synced_${trayType}_L${level}.jpg`;
        const localPolygonsUri = `${FileSystem.documentDirectory}synced_${trayType}_L${level}.json`;

        // Download the actual image
        await FileSystem.downloadAsync(signedS3Url, localImageUri, {
          headers: downloadHeaders
        });

        await FileSystem.writeAsStringAsync(localPolygonsUri, JSON.stringify(polygons));
      }

      setSyncedTemplate({
        imageUri: localImageUri,
        polygons: polygons,
        trayType: trayType,
        level: level
      });

      // Automatically register the synced features
      console.log('🔄 [Bunker] Extracting features from official reference image...');
      await onnxService.loadModels();
      const feats = await onnxService.extractFeatures(localImageUri);
      setReferenceFeatures(feats);

      Alert.alert('✅ Synced', `Official template for ${trayType} L${level} is now available offline.\nPolygons: ${polygons.length}\nImage: Synced\nFeatures: ${feats.scores.length} extracted`);
    } catch (e: any) {
      console.log('🛑 [Bunker] Sync Error Details:', { name: e.name, message: e.message });

      // If it's an AbortError, normally we return. 
      // BUT if we are in DEV mode, it might be a network weirdness masquerading as Abort.
      // So only return if it's NOT a dev usage scenario where we want to try catching it.
      const isAbort = e.name === 'AbortError' || e.message?.includes('Aborted');

      if (isAbort && !__DEV__) {
        console.log('🛑 [Bunker] Sync request aborted (User cancelled)');
        return;
      }

      // MOCK SYNC FALLBACK (If real sync fails, e.g., in dev environment with bad networking)
      // Only do this if we are in DEV mode
      const isNetworkError = e.message?.includes('Network request failed') || e.message?.includes('network') || e.message?.includes('connect');

      console.error('🔴 [Bunker] Sync failed:', e);
      Alert.alert('Sync Error', e.message);
    } finally {
      setIsSyncing(false);
      setProgress('');
    }
  };

  const onRegisterReference = async () => {
    if (!selectedImage) return;

    setIsProcessing(true);
    setProgress('Loading SP...');
    try {
      await onnxService.loadModels();
      setProgress('Extracting Features...');
      const feats = await onnxService.extractFeatures(selectedImage);
      setReferenceFeatures(feats);
      Alert.alert('✅ Registered', `Found ${feats.scores.length} candidate features in reference.`);
    } catch (e: any) {
      console.error(e);
      Alert.alert('Registration Error', e.message);
    } finally {
      setIsProcessing(false);
      setProgress('');
    }
  };

  const onMatchOnDevice = async () => {
    if (!selectedImage || !referenceFeatures) {
      Alert.alert('Missing Info', 'Please sync a template or register a reference image first.');
      return;
    }

    setIsProcessing(true);
    setProgress('Extracting Query...');
    const startTime = performance.now();
    try {
      const queryFeats = await onnxService.extractFeatures(selectedImage);
      setProgress('Matching...');
      const results = await onnxService.matchFeatures(referenceFeatures, queryFeats);

      const matchesData = results.matches;
      const scoresData = results.scores;

      console.log('📱 Local Matching Summary:', {
        num_matches: results.num_matches,
        matches_length: matchesData?.length,
        scores_length: scoresData?.length,
      });
      const validationItems: any[] = [];

      const config = { inputWidth: 1024, inputHeight: 768 };

      // CRITICAL: Always use 1024x768 for normalized coordinates to match inference grid
      const overlayDimensions = { width: config.inputWidth, height: config.inputHeight };

      // --- HOMOGRAPHY ESTIMATION (The "Holy Grail" Feature) ---
      let displayPolygons = syncedTemplate?.polygons || [];
      let homographyApplied = false;



      // Relaxed Check: Use polygons if available, even if Bunker Mode toggle is off
      if (syncedTemplate?.polygons && matchesData) {
        try {
          const srcPts: Point[] = [];
          const dstPts: Point[] = [];

          for (let i = 0; i < matchesData.length; i++) {
            const j = Number(matchesData[i]);
            if (j > -1 && scoresData[i] > 0.1) { // Threshold > 0.1 for more candidates
              srcPts.push({
                x: referenceFeatures.keypoints[i * 2] / config.inputWidth,
                y: referenceFeatures.keypoints[i * 2 + 1] / config.inputHeight
              });
              dstPts.push({
                x: queryFeats.keypoints[j * 2] / config.inputWidth,
                y: queryFeats.keypoints[j * 2 + 1] / config.inputHeight
              });
            }
          }

          if (srcPts.length >= 8) {
            console.log(`📐 [Homography] Estimating with ${srcPts.length} correspondences...`);
            // Increase RANSAC iterations for robustness on mobile
            const { H } = HomographyEstimator.findHomography(srcPts, dstPts, 0.02, 1000);
            if (H) {
              // Sanity check: If the warping results in extreme coordinates, it might be "liquefied"
              // check if corner (0,0) maps to something reasonable
              const testPt = HomographyEstimator.warpPoint(H, { x: 0, y: 0 });
              if (Math.abs(testPt.x) > 5 || Math.abs(testPt.y) > 5) {
                console.warn('⚠️ [Homography] Rejecting unstable matrix (liquefaction detected)');
              } else {
                console.log('✅ [Homography] Success! Warping polygons to perspective...');
                displayPolygons = HomographyEstimator.warpPolygons(H, syncedTemplate.polygons);
                homographyApplied = true;
              }
            } else {
              console.warn('⚠️ [Homography] Estimation failed (could not find consistent model)');
            }
          } else {
            console.log(`ℹ️ [Homography] Skipped: Not enough strong matches (${srcPts.length}/8 required)`);
          }
        } catch (err) {
          console.error('🔴 [Homography] Runtime Error:', err);
        }
      }

      // If we have official polygons from a synced template, use them for status calculation
      // Relaxed Check: Use polygons if available
      if (syncedTemplate.polygons && syncedTemplate.polygons.length > 0) {
        console.log('📦 [Bunker] Using official polygons for status calculation');

        const BE_THRESHOLD = 0.04;

        syncedTemplate.polygons.forEach((poly, idx) => {
          let scoreSum = 0;
          let matchCount = 0;

          // Find all matches that fall within this polygon
          matchesData.forEach((matchIdx: any, refIdx: number) => {
            const queryIdx = Number(matchIdx);
            if (queryIdx === -1) return;

            const rX = referenceFeatures.keypoints[refIdx * 2] / config.inputWidth;
            const rY = referenceFeatures.keypoints[refIdx * 2 + 1] / config.inputHeight;

            let minX = 1, minY = 1, maxX = 0, maxY = 0;
            poly.forEach(p => {
              minX = Math.min(minX, p[0]);
              minY = Math.min(minY, p[1]);
              maxX = Math.max(maxX, p[0]);
              maxY = Math.max(maxY, p[1]);
            });

            if (rX >= minX && rX <= maxX && rY >= minY && rY <= maxY) {
              scoreSum += scoresData[refIdx];
              matchCount++;
            }
          });

          // Calculate REAL similarity using Backend logic: FEATURE DENSITY
          // 10 matches inside the polygon = 100% similarity
          const featureScore = Math.min(1.0, matchCount / 10.0);

          // Hybrid score: if we have features, use them. If not, fallback to a small baseline.
          const slotSim = matchCount > 0 ? featureScore : 0.05;
          const isFitted = slotSim >= BE_THRESHOLD && matchCount >= 1;

          // VISUALIZATION: Use WARPED polygon (Perspective Space)
          validationItems.push({
            slot_index: idx,
            uuid: `official-${idx}`,
            setting: isFitted ? { fitted: true } : { empty: true },
            confidence: slotSim,
            sim: slotSim,
            // Populate stats for UI
            feat_sim: slotSim,
            px_sim: 0,

            threshold: BE_THRESHOLD,
            sim_ratio: slotSim / BE_THRESHOLD,
            low_confidence: slotSim < 0.1,
            normalised_polygon: displayPolygons[idx] || poly,
            label: `${idx} (${Math.round(slotSim * 100)}%)`
          });
        });

      } else {
        // RAW Matching Visualization
        for (let i = 0; i < matchesData.length; i++) {
          const j = Number(matchesData[i]);
          if (j > -1) {
            const score = scoresData[i];
            if (score > 0.1) {
              const qX = queryFeats.keypoints[j * 2];
              const qY = queryFeats.keypoints[j * 2 + 1];

              const normX = qX / config.inputWidth;
              const normY = qY / config.inputHeight;

              validationItems.push({
                uuid: `match-${i}-${j}`,
                setting: { fitted: true },
                confidence: score,
                sim: score,
                feat_sim: score,
                px_sim: 0,
                normalised_polygon: [
                  [normX - 0.006, normY - 0.006],
                  [normX + 0.006, normY - 0.006],
                  [normX + 0.006, normY + 0.006],
                  [normX - 0.006, normY + 0.006]
                ]
              });
            }
          }
        }
      }

      const endTime = performance.now();
      const execTime = Math.round(endTime - startTime);

      setValidationResults({
        raw_results: validationItems,
        image_dimensions: overlayDimensions,
        metrics: {
          processing_time_ms: execTime
        }
      });

      if (syncedTemplate.polygons && syncedTemplate.polygons.length > 0) {
        const fittedCount = validationItems.filter(v => v.setting.fitted).length;
        Alert.alert('🎯 Validation Complete', `Bunker Mode Result:\n${fittedCount} / ${validationItems.length} Instruments Fitted.\n⏱️ Time: ${execTime}ms`);
      } else {
        Alert.alert('🔥 Match Success!', `Visualized ${validationItems.length} valid links on screen.\n⏱️ Time: ${execTime}ms`);
      }

    } catch (e) {
      console.error(e);
      Alert.alert('Matching Error', (e as any).message);
    } finally {
      setIsProcessing(false);
      setProgress('');
    }
  };

  // Sub-renderers for cleaner structure
  const renderHeader = () => (
    // Header removed - title is now in the screen header to avoid duplication
    null
  );

  const renderForm = () => (
    <>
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
        <Text style={styles.label}>Level</Text>
        <View style={styles.levelToggleContainer}>
          {[0, 1, 2].map((lvl) => (
            <TouchableOpacity
              key={lvl}
              style={[
                styles.levelToggleButton,
                level === lvl.toString() && styles.levelToggleButtonSelected,
              ]}
              onPress={() => setLevel(lvl.toString())}
            >
              <Text
                style={[
                  styles.levelToggleButtonText,
                  level === lvl.toString() && styles.levelToggleButtonTextSelected,
                ]}
              >
                Level {lvl}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>
    </>
  );

  const renderImagePicker = () => {
    return (
      <View style={styles.formGroup}>
        <Text style={styles.label}>Image Source</Text>
        <View style={styles.imageSourceToggleContainer}>
          <TouchableOpacity
            style={[
              styles.imageSourceToggleButton,
              imageSource === 'gallery' && styles.imageSourceToggleButtonSelected,
            ]}
            onPress={async () => {
              setImageSource('gallery');
              await pickImage();
            }}
          >
            <Text style={styles.imageSourceIcon}>📁</Text>
            <Text
              style={[
                styles.imageSourceToggleButtonText,
                imageSource === 'gallery' && styles.imageSourceToggleButtonTextSelected,
              ]}
            >
              Gallery
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.imageSourceToggleButton,
              imageSource === 'camera' && styles.imageSourceToggleButtonSelected,
            ]}
            onPress={() => {
              setImageSource('camera');
              takePhoto();
            }}
          >
            <Text style={styles.imageSourceIcon}>📸</Text>
            <Text
              style={[
                styles.imageSourceToggleButtonText,
                imageSource === 'camera' && styles.imageSourceToggleButtonTextSelected,
              ]}
            >
              Camera
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  const renderImagePreview = () => {
    return (
      <View style={styles.imagePreviewContainer}>
        <Pressable
          onPress={handleImagePress}
          style={[
            styles.imageViewer,
            imageUri && imageDimensions ? {
              height: undefined,
              aspectRatio: imageDimensions.width / imageDimensions.height
            } : {}
          ]}
          onLayout={(e) => {
            const { width, height } = e.nativeEvent.layout;
            if (width && height) {
              setContainerDimensions({ width, height });
              if (imageDimensions) {
                calculateDisplayedLayout(width, height, imageDimensions.width, imageDimensions.height);
              }
            }
          }}
        >
          {imageUri ? (
            <>
              <Image
                ref={imageRef}
                source={imageUri ? { uri: imageUri } : undefined}
                style={styles.previewImage}
                onLoad={(e) => {
                  const source = (e.nativeEvent as any).source || {};
                  let width = source.width || (e.nativeEvent as any).width;
                  let height = source.height || (e.nativeEvent as any).height;
                  if (width && height) {
                    setImageDimensions({ width, height });
                    if (containerDimensions) {
                      requestAnimationFrame(() => {
                        calculateDisplayedLayout(containerDimensions.width, containerDimensions.height, width, height);
                      });
                    }
                  }
                }}
              />
              {(() => {
                const finalDims = validationResults?.image_dimensions || imageDimensions;
                if (!finalDims || !displayedImageLayout) {
                  if (validationResults && !displayedImageLayout) {
                    console.warn('⚠️ [TestValidationCard] Validation results present but displayedImageLayout missing');
                  }
                  return null;
                }
                const polygons = (validationResults?.raw_results || []).map(r => ({
                  points: r.normalised_polygon || [],
                  status: ((r.setting?.empty || r.setting?.empty_box) ? 'empty' : (r.setting?.fitted ? 'detected' : 'missing')) as any,
                  uuid: r.uuid || `slot-${r.slot_index}`,
                }));

                // Add template polygons for visual alignment debugging
                const templatePolys = (validationResults?.template_polygons || []).map((tp: [number, number][], idx: number) => ({
                  points: tp,
                  color: 'rgba(0, 255, 255, 0.6)', // Cyan for template
                  status: 'template' as any,
                  label: `T${idx + 1}`,
                  uuid: `template-${idx}`,
                }));

                const allPolygons = [...templatePolys, ...polygons];

                // Debug: Log point counts for slots 7,8,9
                polygons.forEach((p, idx) => {
                  if (idx >= 7 && idx <= 9) {
                    console.log(`🔍 [MainOverlay] Slot ${idx} (uuid=${p.uuid}): ${p.points.length} points, status=${p.status}`);
                  }
                });

                // CRITICAL: Always use local imageDimensions for the overlay logic on mobile.
                // The backend image_dimensions are only for parity/metadata, but visual 
                // alignment MUST stay locked to the pixels currently rendered on screen (local camera capture 16:9).
                const overlayImageWidth = imageDimensions?.width || 1920;
                const overlayImageHeight = imageDimensions?.height || 1080;

                return (
                  <PolygonOverlay
                    polygons={allPolygons}
                    imageWidth={overlayImageWidth}
                    imageHeight={overlayImageHeight}
                    displayedLayout={displayedImageLayout}
                    containerStyle={styles.polygonOverlay}
                    showGuideFrame={true}
                  />
                );
              })()}
            </>
          ) : (
            <View style={styles.emptyImagePlaceholder}>
              <Svg style={styles.dashedBorderOverlay} width="100%" height="100%">
                <Rect
                  x="0"
                  y="0"
                  width="100%"
                  height="100%"
                  fill="none"
                  stroke="#1f5bff"
                  strokeWidth="1"
                  strokeDasharray="8 4"
                  rx="8"
                />
              </Svg>
              <Text style={styles.emptyImagePlaceholderText}>No image selected</Text>
            </View>
          )}
        </Pressable>
        <TouchableOpacity
          style={styles.validateButton}
          onPress={() => {
            if (!selectedImage || !trayType || isProcessing) return;
            runValidation();
          }}
          disabled={!selectedImage || !trayType || isProcessing}
        >
          <Text style={styles.validateButtonIcon}>✓</Text>
          <Text style={styles.validateButtonText}>Validate</Text>
        </TouchableOpacity>
      </View>
    );
  };

  const renderPrimaryActions = () => (
    <View style={styles.primaryActionsSection}>
      {/* SuperGen Toggle */}
      <View style={styles.toggleRow}>
        <Text style={styles.toggleLabel}>Use SuperGen</Text>
        <Switch
          value={useSuperGen}
          onValueChange={setUseSuperGen}
          trackColor={{ false: '#e4e4e7', true: '#14b8a6' }}
          thumbColor={useSuperGen ? '#fff' : '#f4f3f4'}
          ios_backgroundColor="#e4e4e7"
        />
      </View>



      {/* Cloud Validation Button (only shown when not in bunker mode) */}
      {!bunkerMode && (
        <TouchableOpacity
          style={[
            styles.cloudValidationButton,
            (!selectedImage || !trayType || isProcessing) && styles.buttonDisabled,
          ]}
          onPress={(e) => {
            e?.preventDefault?.();
            e?.stopPropagation?.();
            if (!selectedImage || !trayType || isProcessing) return;
            runValidation();
          }}
          disabled={!selectedImage || !trayType || isProcessing}
        >
          <Text style={styles.cloudValidationButtonText}>☁️ Cloud Validation</Text>
        </TouchableOpacity>
      )}
    </View>
  );

  const renderAiEdgeTools = () => (
    <View style={styles.aiEdgeSection}>
      <Text style={styles.sectionTitle}>🤖 On-Device AI Tools</Text>

      {/* 1. Bunker Mode Toggle */}
      <TouchableOpacity
        style={[styles.bunkerToggle, bunkerMode && styles.bunkerToggleActive, { marginBottom: 16 }]}
        onPress={() => setBunkerMode(!bunkerMode)}
      >
        <Text style={styles.bunkerToggleText}>
          {bunkerMode ? '🛡️ Bunker Mode (Offline)' : '🌐 Online Mode (Cloud)'}
        </Text>
      </TouchableOpacity>

      {/* 2. Sync Official Template */}
      <View style={styles.syncSection}>
        <Text style={styles.subSectionTitle}>📦 Bunker Mode Assets</Text>
        <Pressable
          style={({ pressed }) => [
            styles.buttonNoFlex,
            { backgroundColor: isSyncing ? '#6B7280' : '#14b8a6' },
            pressed && { opacity: 0.7 }
          ]}
          onPress={onSyncTemplate}
          disabled={isSyncing}
        >
          {isSyncing ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <Text style={styles.buttonText}>💾 Sync Official Template</Text>
          )}
        </Pressable>
        {syncedTemplate.trayType && (
          <Text style={styles.syncedInfo}>
            ✅ {syncedTemplate.trayType} L{syncedTemplate.level} is cached locally
          </Text>
        )}
      </View>

      {/* 3. In-Device Validation Main Action */}
      <Pressable
        style={({ pressed }) => [
          styles.buttonNoFlex,
          { backgroundColor: '#10B981', marginBottom: 20 }, // Green
          (!selectedImage || !syncedTemplate.polygons) && styles.buttonDisabled,
          pressed && { opacity: 0.7 }
        ]}
        onPress={onMatchOnDevice}
        disabled={!selectedImage || !syncedTemplate.polygons || isProcessing}
      >
        <Text style={styles.buttonText}>📱 In-Device Validation</Text>
      </Pressable>

      {/* 4. LightGlue Matcher Tools */}
      <View style={styles.lightGlueSection}>
        <Text style={styles.subSectionTitle}>🤝 LightGlue Matcher</Text>
        <View style={styles.verticalButtonGroup}>
          {/* Run SuperPoint Extraction */}
          <Pressable
            style={({ pressed }) => [
              styles.buttonNoFlex,
              styles.buttonPrimary,
              (!selectedImage) && styles.buttonDisabled,
              pressed && { opacity: 0.7 }
            ]}
            onPress={runOnDeviceInference}
            disabled={!selectedImage || isProcessing}
          >
            <Text style={styles.buttonText}>⚡️ Run SuperPoint Extraction</Text>
          </Pressable>

          {/* Register Reference Image */}
          <Pressable
            style={({ pressed }) => [
              styles.buttonNoFlex,
              { backgroundColor: '#3B82F6' }, // Blue
              (!selectedImage) && styles.buttonDisabled,
              pressed && { opacity: 0.7 }
            ]}
            onPress={onRegisterReference}
            disabled={!selectedImage || isProcessing}
          >
            <Text style={styles.buttonText}>📸 Register Reference Image</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );

  const renderAnalysisDashboard = () => {
    if (!validationResults?.raw_results || validationResults.raw_results.length === 0) return null;

    // Calculate feature type counts
    const featureTypes: { [key: string]: number } = {};
    validationResults.raw_results.forEach(r => {
      const ft = r.feature_type || 'deep';
      featureTypes[ft] = (featureTypes[ft] || 0) + 1;
    });
    const primaryFeatureType = Object.keys(featureTypes)[0] || 'deep';
    const primaryFeatureCount = featureTypes[primaryFeatureType] || 0;

    // Calculate averages
    const avgSim = validationResults.raw_results.reduce((sum: number, r: any) => {
      const sim = r.base_sim !== undefined ? r.base_sim : (r.sim_ratio || 0) * (r.threshold || 0);
      return sum + sim;
    }, 0) / validationResults.raw_results.length;
    const avgConf = validationResults.raw_results.reduce((sum: number, r: any) => sum + (r.confidence || 0), 0) / validationResults.raw_results.length;
    const avgThr = validationResults.raw_results.reduce((sum: number, r: any) => sum + (r.threshold || 0), 0) / validationResults.raw_results.length;

    return (
      <View style={styles.summaryCardsContainer}>
        {/* FEATURES Card */}
        <View style={styles.summaryCard}>
          <Text style={styles.summaryCardLabel}>FEATURES</Text>
          <Text style={styles.summaryCardValue}>{primaryFeatureType}: {primaryFeatureCount}</Text>
        </View>

        {/* AVERAGES Card */}
        <View style={styles.summaryCard}>
          <Text style={styles.summaryCardLabel}>AVERAGES</Text>
          <View style={styles.summaryCardValues}>
            <Text style={styles.summaryCardValue}>
              Sim: {(avgSim * 100).toFixed(1)}%
            </Text>
            <Text style={styles.summaryCardValue}>
              Conf: {(avgConf * 100).toFixed(1)}%
            </Text>
            <Text style={styles.summaryCardValue}>
              Thr: {(avgThr * 100).toFixed(1)}%
            </Text>
          </View>
        </View>
      </View>
    );
  };

  const renderResults = () => {
    if (!validationResults) return null;

    return (
      <View style={styles.resultsCard}>
        <Text style={styles.resultsTitle}>Validation Results</Text>

        {isProcessing ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#14b8a6" />
            <Text style={styles.loadingText}>Processing... {progress}</Text>
          </View>
        ) : validationError ? (
          <View style={styles.errorContainer}>
            <Text style={styles.errorText}>❌ Error: {validationError}</Text>
          </View>
        ) : (
          <View style={styles.resultsContent}>
            <View style={styles.resultSummary}>
              {/* ✅ NEW: Check for Global Validation Failure (e.g. Alignment Failed) */}
              {validationResults.detected_instruments?.length === 0 &&
                validationResults.missing_instruments?.length > 0 &&
                validationResults.raw_results?.[0]?.alignment?.quality_valid === false && (
                  <View style={{ marginBottom: 16, padding: 12, backgroundColor: '#FEE2E2', borderRadius: 8, borderWidth: 1, borderColor: '#EF4444' }}>
                    <Text style={{ color: '#B91C1C', fontWeight: 'bold', fontSize: 16, marginBottom: 4 }}>
                      ⚠️ Validation Failed
                    </Text>
                    <Text style={{ color: '#B91C1C', fontSize: 14 }}>
                      Not able to do validation due to poor image alignment or invalid tray.
                    </Text>
                  </View>
                )}

              <Text style={styles.resultSummaryText}>
                <Text style={styles.resultSummaryLabel}>Status:</Text> Completed
              </Text>
              {inferenceTime !== null && (
                <Text style={styles.resultSummaryText}>
                  <Text style={styles.resultSummaryLabel}>Inference Time:</Text> {(inferenceTime / 1000).toFixed(2)}s
                </Text>
              )}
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

            {renderAnalysisDashboard()}

            {/* Validation Legend */}
            <View style={styles.legendContainer}>
              <Text style={styles.legendTitle}>How to Read Results:</Text>

              <View style={styles.legendItem}>
                <Text style={[styles.legendLabel, { color: '#10b981' }]}>Sim %</Text>
                <Text style={styles.legendText}>
                  Visual Match Score (Texture + Shape). High % means it LOOkS correct.
                </Text>
              </View>

              <View style={styles.legendItem}>
                <Text style={[styles.legendLabel, { color: '#10b981' }]}>Green</Text>
                <Text style={styles.legendText}>
                  "Fitted" = Model Approved. Passed strict geometric & confidence checks.
                </Text>
              </View>

              <View style={styles.legendItem}>
                <Text style={[styles.legendLabel, { color: '#ef4444' }]}>Red</Text>
                <Text style={styles.legendText}>
                  "Wrong/Misfit" = Model Rejected. Even if Sim % is high, the model found a flaw (e.g. rotation off).
                </Text>
              </View>
            </View>

            {/* Debug Raw Results Toggle */}
            {validationResults && (
              <View style={{ marginTop: 16, marginBottom: 16 }}>
                <TouchableOpacity
                  style={[styles.buttonNoFlex, { backgroundColor: '#475569', marginBottom: 8 }]}
                  onPress={() => setShowRawResults(!showRawResults)}
                >
                  <Text style={styles.buttonText}>
                    {showRawResults ? 'Hide Raw JSON' : '🔍 View Raw JSON from Cloud'}
                  </Text>
                </TouchableOpacity>

                {showRawResults && (
                  <View style={styles.debugJsonContainer}>
                    <ScrollView style={{ maxHeight: 400 }} nestedScrollEnabled={true}>
                      <Text style={styles.debugJsonText}>
                        {JSON.stringify({
                          image_dimensions: validationResults.image_dimensions,
                          raw_results_count: validationResults.raw_results?.length,
                          first_result: validationResults.raw_results?.[0],
                          all_results: validationResults.raw_results || []
                        }, null, 2)}
                      </Text>
                    </ScrollView>
                  </View>
                )}
              </View>
            )}

            {validationResults.raw_results && validationResults.raw_results.length > 0 && (
              <View style={styles.resultsList}>
                {validationResults.raw_results.map((result, index) => {
                  const simValue = result.base_sim !== undefined
                    ? result.base_sim
                    : (result.sim_ratio || 0) * (result.threshold || 0);
                  const simPercent = (simValue * 100).toFixed(1);
                  const pxSim = result.px_sim !== undefined ? (result.px_sim * 100).toFixed(0) : '0';
                  const featSim = result.feat_sim !== undefined ? (result.feat_sim * 100).toFixed(0) : '0';
                  const thrPercent = result.threshold !== undefined ? (result.threshold * 100).toFixed(1) : '0.0';
                  const confPercent = result.confidence !== undefined ? (result.confidence * 100).toFixed(0) : '100';
                  const isPassed = simValue >= (result.threshold || 0);

                  return (
                    <View key={index} style={styles.resultItem}>
                      <View style={styles.slotHeader}>
                        <Text style={styles.slotIndex}>Slot {result.slot_index + 1}:</Text>
                        {result.setting?.fitted ? (
                          <View style={styles.statusBadgeFitted}>
                            <Text style={styles.statusTextFitted}>Fitted</Text>
                          </View>
                        ) : (
                          // Show negative status (Wrong/Misfit/Empty)
                          <View style={result.status === 'wrong' || result.status === 'misfit' ? styles.statusBadgeError : styles.statusBadgeWarning}>
                            <Text style={styles.statusTextFitted}>
                              {result.status ? result.status.toUpperCase() : 'MISSING'}
                            </Text>
                          </View>
                        )}
                      </View>

                      {result.feature_type && (
                        <Text style={styles.featureTypeLabel}>{result.feature_type}</Text>
                      )}

                      <View style={styles.slotMetrics}>
                        <Text style={styles.simMetric}>
                          Score: {simPercent}%
                        </Text>
                        <Text style={[styles.simMetric, { color: '#64748b', fontSize: 12 }]}>
                          Misfit: {pxSim}% | Empty: {featSim}%
                        </Text>
                        <Text style={styles.thrMetric}>
                          Thr: {thrPercent}%
                        </Text>
                        {isPassed && (
                          <Text style={styles.checkmark}>✓</Text>
                        )}
                        <Text style={styles.confMetric}>
                          {confPercent}%
                        </Text>
                      </View>

                      {result.uuid && (
                        <Text style={styles.uuid} numberOfLines={1}>
                          {result.uuid}
                        </Text>
                      )}
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        )}
      </View>
    );
  };

  return (
    <View style={styles.card}>
      {/* Header removed - title is now in the screen header to avoid duplication */}

      <View style={styles.cardBody}>
        {renderForm()}
        {renderImagePicker()}
        {renderImagePreview()}
        {renderPrimaryActions()}
        {renderAiEdgeTools()}
        {renderResults()}
      </View>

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
              const { width: layoutWidth, height: layoutHeight } = e.nativeEvent.layout;
              // Use results dimensions if available, else fallback to selected image dims
              const finalImageDims = validationResults?.image_dimensions || imageDimensions;

              if (finalImageDims && layoutWidth > 0 && layoutHeight > 0 && finalImageDims.width > 0 && finalImageDims.height > 0) {
                const imgAspect = finalImageDims.width / finalImageDims.height;
                const containerAspect = layoutWidth / layoutHeight;

                let displayedWidth, displayedHeight, offsetX = 0, offsetY = 0;

                if (imgAspect > containerAspect) {
                  // Image is wider - fit to container width, center vertically
                  displayedWidth = layoutWidth;
                  displayedHeight = layoutWidth / imgAspect;
                  offsetY = (layoutHeight - displayedHeight) / 2;
                } else {
                  // Image is taller - fit to container height, center horizontally
                  displayedHeight = layoutHeight;
                  displayedWidth = layoutHeight * imgAspect;
                  offsetX = (layoutWidth - displayedWidth) / 2;
                }

                // Always update to ensure centering is correct
                setZoomLayout({ x: offsetX, y: offsetY, width: displayedWidth, height: displayedHeight });
              }
            }}
          >
            <ScrollView
              maximumZoomScale={5}
              minimumZoomScale={1}
              showsHorizontalScrollIndicator={false}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.scrollViewContent}
              centerContent={true}
            >
              {imageUri && (
                <View style={styles.modalImageContainer}>
                  {zoomLayout ? (
                    // TIGHT WRAPPER MODE: Layout is known, force exact dimensions
                    <View style={{
                      width: zoomLayout.width,
                      height: zoomLayout.height,
                      position: 'relative',
                      // No overflow hidden so polygons at edge are visible
                    }}>
                      <Image
                        source={imageUri ? { uri: imageUri } : undefined}
                        style={{
                          width: '100%',
                          height: '100%',
                          resizeMode: 'stretch' // Force fill the wrapper, wrapper aspect == image aspect
                        }}
                      />
                      {validationResults && (() => {
                        const finalDims = validationResults.image_dimensions || imageDimensions || { width: 1, height: 1 };

                        // Prep polygons (copied logic)
                        const rawResults = Array.isArray(validationResults.raw_results) ? validationResults.raw_results : [];
                        const polygons = rawResults.map(r => ({
                          points: r.normalised_polygon || [],
                          status: ((r.setting?.empty || r.setting?.empty_box || !r.setting?.fitted) ? 'empty' : 'detected') as any,
                          uuid: r.uuid || `slot-${r.slot_index}`,
                          label: `S${r.slot_index + 1}`,
                        }));
                        const templatePolys = (validationResults?.template_polygons || []).map((tp: [number, number][], idx: number) => ({
                          points: tp,
                          color: '#00FFFF',
                          status: 'template' as any,
                          label: `T${idx + 1}`,
                          uuid: `template-${idx}`,
                        }));
                        const allPolygons = [...templatePolys, ...polygons];

                        // displayedLayout for PolygonOverlay internal mapping
                        // In Tight Wrapper, we want it to treat the "screen" as matching the wrapper size
                        // Since we are 100% of wrapper, x/y are 0
                        const tightLayout = { x: 0, y: 0, width: zoomLayout.width, height: zoomLayout.height };

                        return (
                          <PolygonOverlay
                            polygons={allPolygons}
                            imageWidth={finalDims.width}
                            imageHeight={finalDims.height}
                            displayedLayout={tightLayout}
                            containerStyle={{
                              position: 'absolute',
                              top: 0,
                              left: 0,
                              width: '100%',
                              height: '100%',
                              zIndex: 10
                            }}
                            showGuideFrame={true}
                          />
                        );
                      })()}
                    </View>
                  ) : (
                    // FALLBACK MODE: Layout not ready, render Image normally to trigger onLayout
                    <Image
                      source={imageUri ? { uri: imageUri } : undefined}
                      style={styles.modalImage}
                      resizeMode="contain"
                    />
                  )}
                </View>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#fff',
    borderRadius: 0,
    margin: 0,
    marginBottom: 0,
    // Remove shadow for cleaner look
  },
  cardHeader: {
    backgroundColor: 'transparent',
    padding: 0,
    borderBottomWidth: 0,
    marginBottom: 24,
  },
  cardTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: '#18181b',
    lineHeight: 32,
  },
  cardBody: {
    padding: 24,
    paddingBottom: 20,
  },
  formGroup: {
    marginBottom: 24,
  },
  label: {
    fontSize: 14,
    fontWeight: '500',
    color: '#18181b',
    marginBottom: 8,
    lineHeight: 20,
  },
  input: {
    backgroundColor: '#fff',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 6,
    fontSize: 14,
    borderWidth: 1,
    borderColor: '#e4e4e7',
    height: 40,
    color: '#18181b',
  },
  levelToggleContainer: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e4e4e7',
    borderRadius: 8,
    padding: 2,
    gap: 2,
  },
  levelToggleButton: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 6,
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    height: 40,
  },
  levelToggleButtonSelected: {
    backgroundColor: '#f4f4f5',
  },
  levelToggleButtonText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#18181b',
    lineHeight: 20,
  },
  levelToggleButtonTextSelected: {
    color: '#18181b',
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
    backgroundColor: '#14b8a6',
    borderColor: '#14b8a6',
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
  imageSourceToggleContainer: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e4e4e7',
    borderRadius: 8,
    padding: 2,
    gap: 2,
  },
  imageSourceToggleButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 6,
    backgroundColor: 'transparent',
    height: 40,
  },
  imageSourceToggleButtonSelected: {
    backgroundColor: '#f4f4f5',
  },
  imageSourceIcon: {
    fontSize: 16,
  },
  imageSourceToggleButtonText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#18181b',
    lineHeight: 20,
  },
  imageSourceToggleButtonTextSelected: {
    color: '#18181b',
  },
  imagePreviewContainer: {
    width: '100%',
    gap: 12,
  },
  imageViewer: {
    width: '100%',
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: '#000', // Black background for letterboxing
    borderWidth: 1,
    borderColor: '#1f5bff',
    position: 'relative',
    minHeight: 200, // Minimum height if no image
  },
  emptyImagePlaceholder: {
    width: '100%',
    height: 285,
    backgroundColor: '#fafafa',
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  emptyImagePlaceholderText: {
    fontSize: 14,
    color: '#64748b',
    fontWeight: '500',
  },
  dashedBorderOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    pointerEvents: 'none',
  },
  validateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#14b8a6',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 9999,
    width: '100%',
    height: 36,
    opacity: 0.6,
  },
  validateButtonIcon: {
    fontSize: 16,
    color: '#fafafa',
  },
  validateButtonText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#fafafa',
    lineHeight: 20,
  },
  imagePreview: {
    alignItems: 'center',
    marginTop: 8,
    width: '100%',
  },
  imageContainer: {
    width: '100%',
    marginBottom: 8,
    borderRadius: 8,
    overflow: 'visible',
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
    color: '#14b8a6',
    fontWeight: '600',
  },
  imageName: {
    fontSize: 12,
    color: '#666',
  },
  subSectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#4b5563',
    marginBottom: 12,
  },
  verticalButtonGroup: {
    flexDirection: 'column',
    gap: 12,
  },
  button: {
    flex: 1,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignItems: 'center',
  },
  buttonNoFlex: {
    width: '100%',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignItems: 'center',
  },
  buttonPrimary: {
    backgroundColor: '#14b8a6',
  },
  buttonSuccess: {
    backgroundColor: '#14b8a6',
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  primaryActionsSection: {
    marginTop: 24,
    marginBottom: 16,
  },
  aiEdgeSection: {
    marginTop: 8,
    padding: 16,
    backgroundColor: '#F3F4F6', // Light gray background
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#374151',
    marginBottom: 16,
  },
  lightGlueSection: {
    marginTop: 20,
    paddingTop: 20,
    borderTopWidth: 1,
    borderTopColor: '#D1D5DB',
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
    color: '#14b8a6',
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
    marginBottom: 4,
  },
  slotIndex: {
    fontSize: 14,
    fontWeight: '600',
    color: '#7c3aed', // Purple/lavender color from Figma
    fontFamily: 'Inter',
  },
  statusBadgeFitted: {
    backgroundColor: '#10b981', // Green for Fitted
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 4,
  },
  statusBadgeError: {
    backgroundColor: '#ef4444', // Red for Wrong/Misfit
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 4,
  },
  statusBadgeWarning: {
    backgroundColor: '#f59e0b', // Amber for Warning/Missing
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 4,
  },
  statusTextFitted: {
    fontSize: 12,
    fontWeight: '600',
    color: '#ffffff',
    fontFamily: 'Inter',
  },
  featureTypeLabel: {
    fontSize: 13,
    fontWeight: '500',
    color: '#7c3aed', // Purple/lavender color
    fontFamily: 'Inter',
    marginBottom: 4,
  },
  slotMetrics: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  simMetric: {
    fontSize: 13,
    fontWeight: '500',
    color: '#10b981', // Green color for Sim
    fontFamily: 'Inter',
  },
  thrMetric: {
    fontSize: 13,
    fontWeight: '500',
    color: '#3b82f6', // Blue color for Thr
    fontFamily: 'Inter',
  },
  checkmark: {
    fontSize: 16,
    fontWeight: '700',
    color: '#10b981', // Green checkmark
  },
  confMetric: {
    fontSize: 13,
    fontWeight: '500',
    color: '#10b981', // Green color for confidence percentage
    fontFamily: 'Inter',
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
  // ✅ Summary Cards (Figma Design)
  summaryCardsContainer: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 16,
    marginBottom: 16,
  },
  summaryCard: {
    flex: 1,
    backgroundColor: '#f9fafb',
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e4e4e7',
  },
  summaryCardLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#71717a',
    marginBottom: 8,
    textTransform: 'uppercase',
    fontFamily: 'Inter',
    letterSpacing: 0.5,
  },
  summaryCardValues: {
    gap: 4,
  },
  summaryCardValue: {
    fontSize: 13,
    fontWeight: '500',
    color: '#7c3aed', // Purple/lavender color
    fontFamily: 'Inter',
    lineHeight: 18,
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
    color: '#71717a',
    fontFamily: 'Inter',
    marginTop: 6,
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
  legendContainer: {
    backgroundColor: '#fff',
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    marginTop: 16,
    marginBottom: 8,
  },
  legendTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#333',
    marginBottom: 8,
    fontFamily: 'Inter',
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 6,
  },
  legendLabel: {
    fontSize: 11,
    fontWeight: '700',
    width: 60,
    fontFamily: 'Inter',
  },
  legendText: {
    fontSize: 11,
    color: '#555',
    flex: 1,
    fontFamily: 'Inter',
    lineHeight: 16,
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
  scrollViewContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    minWidth: '100%',
    minHeight: '100%',
  },
  modalImageContainer: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalImage: {
    width: '100%',
    height: '100%',
    maxWidth: '100%',
    maxHeight: '100%',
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
  debugJsonContainer: {
    backgroundColor: '#111827',
    padding: 12,
    borderRadius: 8,
    marginTop: 8,
  },
  debugJsonText: {
    color: '#10B981',
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    fontSize: 11,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
  },
  toggleLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: '#18181b',
    lineHeight: 20,
  },
  bunkerToggle: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e4e4e7',
    alignItems: 'center',
  },
  bunkerToggleActive: {
    backgroundColor: '#f4f4f5',
    borderColor: '#14b8a6',
  },
  bunkerToggleText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#18181b',
    lineHeight: 20,
  },
  cloudValidationButton: {
    width: '100%',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: '#14b8a6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cloudValidationButtonText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#fafafa',
    lineHeight: 20,
  },
  syncSection: {
    backgroundColor: '#f3f4f6',
    padding: 12,
    borderRadius: 8,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  syncedInfo: {
    fontSize: 12,
    color: '#059669',
    marginTop: 8,
    fontStyle: 'italic',
    textAlign: 'center',
  },
});
