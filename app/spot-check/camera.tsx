import { useState, useRef, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert, Platform } from 'react-native';
import { CameraView, CameraType, useCameraPermissions } from 'expo-camera';
import * as ScreenOrientation from 'expo-screen-orientation';
import { useRouter } from 'expo-router';
import { useAppDispatch } from '../../src/hooks/useAppDispatch';
import { processCapturedImage, getNetworkType, getOptimalResolution } from '../../src/utils/imageUtils';
import { setImage } from '../../src/stores/validationSlice';
import LoadingScreen from '../../src/components/LoadingScreen';

/**
 * Camera Capture Screen
 * Phase 1: Spot Check Workflow
 * 
 * Features:
 * - High-resolution capture (4032x3024 or higher)
 * - Network-adaptive resolution
 * - Image compression (85-90% JPEG quality)
 * - Size management for endpoint routing
 */
export default function CameraScreen() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const [facing, setFacing] = useState<CameraType>('back');
  const [permission, requestPermission] = useCameraPermissions();
  const [isCapturing, setIsCapturing] = useState(false);
  const [networkType, setNetworkType] = useState<'wifi' | '4g' | '5g' | 'unknown'>('unknown');
  const [pictureSize, setPictureSize] = useState<string | undefined>(undefined);
  const cameraRef = useRef<CameraView>(null);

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

  return (
    <View style={styles.container}>
      <CameraView
        ref={cameraRef}
        style={styles.camera}
        facing={facing}
        mode="picture"
        pictureSize={pictureSize} // Set to maximum available resolution
      />
      
      {/* Overlay using absolute positioning (CameraView doesn't support children) */}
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

      {/* Green rectangular guide overlay - similar to Android app */}
      <View style={styles.guideOverlay}>
        <View style={styles.guideFrame} />
        <Text style={styles.guideText}>Align tray with guide before you proceed</Text>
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
    backgroundColor: '#000',
  },
  camera: {
    flex: 1,
  },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'transparent',
    justifyContent: 'space-between',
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
  guideOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    pointerEvents: 'none', // Allow touches to pass through
  },
  guideFrame: {
    // Match the "square of action" dimensions from PolygonOverlay and Android app
    // These are the same dimensions used for ML inference alignment
    position: 'absolute',
    left: '11%',   // 11% from left (matches PolygonOverlay)
    top: '23%',    // 23% from top (matches PolygonOverlay)
    width: '78%',  // 78% of width (matches PolygonOverlay)
    height: '54%', // 54% of height (matches PolygonOverlay)
    borderWidth: 4,
    borderColor: 'rgba(0, 255, 0, 0.8)', // Green with 80% opacity (matches Android green overlay)
    borderRadius: 8,
    backgroundColor: 'transparent',
    // No maxWidth constraint - using percentage-based positioning to match PolygonOverlay dimensions
  },
  guideText: {
    position: 'absolute',
    bottom: 120, // Position above the capture button
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 8,
    marginHorizontal: 20,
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

