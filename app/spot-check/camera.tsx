import { useState, useRef, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert, Platform, Dimensions } from 'react-native';
import { CameraView, CameraType, useCameraPermissions } from 'expo-camera';
import * as ScreenOrientation from 'expo-screen-orientation';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useAppDispatch } from '../../src/hooks/useAppDispatch';
import { processCapturedImage, getNetworkType, getOptimalResolution } from '../../src/utils/imageUtils';
import { setImage } from '../../src/stores/validationSlice';
import LoadingScreen from '../../src/components/LoadingScreen';
import PolygonOverlay from '../../src/components/PolygonOverlay';

/**
 * Camera Capture Screen
 * Phase 1: Spot Check Workflow
 * 
 * Features:
 * - High-resolution capture (4032x3024 or higher)
 * - Network-adaptive resolution
 * - Image compression (85-90% JPEG quality)
 * - Size management for endpoint routing
 * - Correct 4:3 Aspect Ratio preview and Overlay
 */
export default function CameraScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const dispatch = useAppDispatch();
  const [facing, setFacing] = useState<CameraType>('back');
  const [permission, requestPermission] = useCameraPermissions();
  const [isCapturing, setIsCapturing] = useState(false);
  const [networkType, setNetworkType] = useState<'wifi' | '4g' | '5g' | 'unknown'>('unknown');
  const [pictureSize, setPictureSize] = useState<string | undefined>(undefined);
  const cameraRef = useRef<CameraView>(null);

  // Layout state for 4:3 constraint
  const [containerLayout, setContainerLayout] = useState<{ width: number; height: number } | null>(null);

  useEffect(() => {
    // Get network type for adaptive resolution
    getNetworkType().then(setNetworkType);

    // Get available picture sizes and set to maximum resolution
    const setupCameraResolution = async () => {
      if (cameraRef.current) {
        try {
          // Get available picture sizes (no argument - returns all available sizes)
          const sizes = await cameraRef.current.getAvailablePictureSizesAsync();
          console.log('📸 Available picture sizes:', sizes);

          if (sizes && sizes.length > 0) {
            // Find the highest resolution by calculating total pixels
            const highestSize = sizes.reduce((max, current) => {
              const maxParts = max.split('x');
              const currentParts = current.split('x');
              const maxPixels = parseInt(maxParts[0]) * parseInt(maxParts[1]);
              const currentPixels = parseInt(currentParts[0]) * parseInt(currentParts[1]);
              return currentPixels > maxPixels ? current : max;
            });

            console.log('✅ Setting picture size to maximum:', highestSize);
            setPictureSize(highestSize);
          }
        } catch (error) {
          console.warn('⚠️ Failed to get available picture sizes:', error);
          // Continue without setting pictureSize - expo-camera will use default
        }
      }
    };

    // Lock screen orientation to landscape (horizontal)
    const lockOrientation = async () => {
      try {
        await ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE);
      } catch (error) {
        console.warn('Failed to lock orientation:', error);
      }
    };

    lockOrientation();
    setupCameraResolution();

    // Unlock orientation when component unmounts
    return () => {
      ScreenOrientation.unlockAsync().catch((error) => {
        console.warn('Failed to unlock orientation:', error);
      });
    };
  }, []);

  const handleCapture = async () => {
    if (!cameraRef.current) {
      Alert.alert('Error', 'Camera not ready');
      return;
    }

    if (isCapturing) {
      return; // Prevent multiple captures
    }

    setIsCapturing(true);

    try {
      // Take picture at MAXIMUM resolution using pictureSize setting
      // pictureSize is set on CameraView component to the highest available resolution
      const photo = await cameraRef.current.takePictureAsync({
        quality: 1.0, // Maximum quality for initial capture
        base64: false, // We'll process it separately
        skipProcessing: false, // Let camera do initial processing
        // Note: pictureSize is set on CameraView component, not here
      });

      if (!photo) {
        throw new Error('Failed to capture image');
      }

      console.log('📸 Image captured at native resolution:', {
        width: photo.width,
        height: photo.height,
        uri: photo.uri.substring(0, 50) + '...',
        aspectRatio: (photo.width / photo.height).toFixed(2),
      });

      // Warn if resolution is too low (below minimum required for ML models)
      if (photo.width < 3000 || photo.height < 2000) {
        console.warn('⚠️ [Camera] Captured resolution is lower than expected:', {
          captured: `${photo.width}x${photo.height}`,
          expected: '4032x3024 or higher (minimum 3024x2268)',
          note: 'expo-camera may be capturing at preview resolution. Consider using expo-image-picker with camera mode for higher resolution.',
        });
      }

      // Process image: For local inference, uses full quality automatically
      // For cloud, will use optimized quality (handled by processCapturedImage)
      // Note: getOptimalResolution is commented out - local always uses full quality
      const processed = await processCapturedImage(photo.uri, {
        // Options are ignored for local inference (full quality used)
        // For cloud, these would be used but we'll implement S3 strategy later
        quality: 0.85, // Only used for cloud
        maxWidth: 5472, // Only used for cloud
        maxHeight: 3648, // Only used for cloud
      });

      // Warn if we had to upscale
      if (photo.width < processed.width || photo.height < processed.height) {
        console.warn('⚠️ [Camera] Image was upscaled:', {
          original: `${photo.width}x${photo.height}`,
          processed: `${processed.width}x${processed.height}`,
          note: 'Upscaling reduces quality. Consider using expo-image-picker with camera mode for native high-resolution capture.',
        });
      }

      console.log('📸 Image captured:', {
        dimensions: `${processed.width}x${processed.height}`,
        size: `${(processed.size / (1024 * 1024)).toFixed(2)}MB`,
        quality: `${processed.quality}%`,
        useAsyncEndpoint: processed.shouldUseAsyncEndpoint,
      });

      // Store image in Redux
      dispatch(setImage({
        uri: processed.uri,
        base64: processed.base64,
        width: processed.width,
        height: processed.height,
      }));

      // Check for returnTo param
      // If present, go back (or to specific route) instead of scanning
      // This allows TestValidationCard to use this camera
      if (params.returnTo) {
        console.log('✅ [Camera] Returning to previous screen (Test Validation mode)');
        router.back();
        return;
      }

      // Navigate to scanning progress screen (new intermediate screen)
      router.push('/spot-check/scanning');
    } catch (error) {
      console.error('Camera capture error:', error);
      Alert.alert(
        'Capture Failed',
        error instanceof Error ? error.message : 'Failed to capture image'
      );
    } finally {
      setIsCapturing(false);
    }
  };

  const toggleCameraFacing = () => {
    setFacing((current) => (current === 'back' ? 'front' : 'back'));
  };

  if (!permission) {
    // Camera permissions are still loading
    return <LoadingScreen message="Requesting camera permissions..." />;
  }

  if (!permission.granted) {
    // Camera permissions are not granted yet
    return (
      <View style={styles.container}>
        <Text style={styles.message}>We need your permission to use the camera</Text>
        <TouchableOpacity style={styles.button} onPress={requestPermission}>
          <Text style={styles.buttonText}>Grant Permission</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()}
        >
          <Text style={styles.backButtonText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // Calculate the 4:3 dimension that fits in the container
  const getCameraDimensions = () => {
    if (!containerLayout) return { width: 0, height: 0, x: 0, y: 0 };

    // We want 16:9 aspect ratio for maximum sensor utilization in landscape
    const targetAspect = 16 / 9;
    const containerAspect = containerLayout.width / containerLayout.height;

    let width, height;

    if (containerAspect > targetAspect) {
      // Container is wider than 4:3 (e.g. 16:9 landscape)
      // Fit height, calculate width
      height = containerLayout.height;
      width = height * targetAspect;
    } else {
      // Container is taller than 4:3 (unlikely in landscape, but possible)
      // Fit width, calculate height
      width = containerLayout.width;
      height = width / targetAspect;
    }

    // Center it
    const x = (containerLayout.width - width) / 2;
    const y = (containerLayout.height - height) / 2;

    return { width, height, x, y };
  };

  const cameraDims = getCameraDimensions();

  return (
    <View style={styles.container}>
      {/* Container for Camera Preview + Overlay */}
      <View
        style={styles.previewContainer}
        onLayout={(e) => setContainerLayout(e.nativeEvent.layout)}
      >
        {containerLayout && cameraDims.width > 0 && (
          <View
            style={{
              position: 'absolute',
              left: cameraDims.x,
              top: cameraDims.y,
              width: cameraDims.width,
              height: cameraDims.height,
              overflow: 'hidden', // Ensure content stays within 4:3 bounds
            }}
          >
            <CameraView
              ref={cameraRef}
              style={{ flex: 1 }}
              facing={facing}
              mode="picture"
              pictureSize={pictureSize} // Set to maximum available resolution
            />
            {/* Overlay: Rendered exactly as in TestValidationCard */}
            <PolygonOverlay
              polygons={[]} // No polygons initially
              imageWidth={4032} // Mock full resolution
              imageHeight={3024} // Mock full resolution
              showGuideFrame={true}
              displayedLayout={{
                x: 0, // Relative to the CameraView container (which is 4:3)
                y: 0,
                width: cameraDims.width,
                height: cameraDims.height
              }}
            // We pass containerLayout which is irrelevant here because we pass displayedLayout
            />
            <Text style={styles.guideText}>Align tray with guide before you proceed</Text>
          </View>
        )}
      </View>

      {/* UI Controls Overlay (Full Screen) */}
      <View style={styles.overlay}>
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.headerButton}
            onPress={() => router.back()}
          >
            <Text style={styles.headerButtonText}>← Back</Text>
          </TouchableOpacity>
          <View style={styles.networkIndicator}>
            <Text style={styles.networkText}>
              {networkType === 'wifi' ? '📶 WiFi' :
                networkType === '5g' ? '📶 5G' :
                  networkType === '4g' ? '📶 4G' : '📶 Unknown'}
            </Text>
          </View>
        </View>

        <View style={styles.footer}>
          {/* Cancel button (left) */}
          <TouchableOpacity
            style={styles.cancelButton}
            onPress={() => router.back()}
            disabled={isCapturing}
          >
            <Text style={styles.cancelButtonText}>Cancel</Text>
          </TouchableOpacity>

          {/* Align & Scan button (right, teal/green) */}
          <TouchableOpacity
            style={[styles.alignScanButton, isCapturing && styles.alignScanButtonDisabled]}
            onPress={handleCapture}
            disabled={isCapturing}
          // Note: No orientation check - allows capture at any angle (unlike Android app)
          >
            <Text style={styles.alignScanButtonText}>
              {isCapturing ? 'Processing...' : 'Align & Scan'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {isCapturing && (
        <View style={styles.capturingOverlay}>
          <Text style={styles.capturingText}>Processing image...</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000', // Black background for bars
  },
  previewContainer: {
    flex: 1, // Start below header/footer if needed, but here we want full screen minus overlap
    // Actually we want camera to be "behind" controls
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 1,
  },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'transparent',
    justifyContent: 'space-between',
    zIndex: 10, // Ensure header/footer controls are clickable
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    paddingTop: Platform.OS === 'ios' ? 50 : 20,
  },
  headerButton: {
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 8,
  },
  headerButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  networkIndicator: {
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  networkText: {
    color: '#fff',
    fontSize: 14,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    paddingBottom: Platform.OS === 'ios' ? 40 : 20,
  },
  cancelButton: {
    backgroundColor: 'rgba(102, 102, 102, 0.8)', // Dark gray
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 8,
    minWidth: 100,
    alignItems: 'center',
  },
  cancelButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  alignScanButton: {
    backgroundColor: '#00CED1', // Teal/green (matching reference images)
    paddingVertical: 14,
    paddingHorizontal: 32,
    borderRadius: 8,
    minWidth: 140,
    alignItems: 'center',
    shadowColor: '#00CED1',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 5,
  },
  alignScanButtonDisabled: {
    opacity: 0.6,
  },
  alignScanButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  guideText: {
    position: 'absolute',
    bottom: 40, // Position relative to the camera view bottom
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignSelf: 'center',
  },
  capturingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 20, // Topmost
  },
  capturingText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
  },
  message: {
    textAlign: 'center',
    paddingBottom: 10,
    fontSize: 16,
    color: '#fff',
  },
  button: {
    backgroundColor: '#007AFF',
    paddingVertical: 16,
    paddingHorizontal: 32,
    borderRadius: 8,
    alignItems: 'center',
    marginBottom: 16,
  },
  buttonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
  },
  backButton: {
    paddingVertical: 12,
    paddingHorizontal: 24,
  },
  backButtonText: {
    color: '#007AFF',
    fontSize: 16,
  },
});

