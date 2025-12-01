import { useState, useRef, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert, Platform } from 'react-native';
import { CameraView, CameraType, useCameraPermissions } from 'expo-camera';
import { useRouter } from 'expo-router';
import { processCapturedImage, getNetworkType, getOptimalResolution } from '../../src/utils/imageUtils';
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
  const [facing, setFacing] = useState<CameraType>('back');
  const [permission, requestPermission] = useCameraPermissions();
  const [isCapturing, setIsCapturing] = useState(false);
  const [networkType, setNetworkType] = useState<'wifi' | '4g' | '5g' | 'unknown'>('unknown');
  const cameraRef = useRef<CameraView>(null);

  useEffect(() => {
    // Get network type for adaptive resolution
    getNetworkType().then(setNetworkType);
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
      // Get optimal resolution based on network
      const resolution = getOptimalResolution(networkType);
      
      // Take picture with high resolution
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.9, // High quality for capture (will be compressed later)
        base64: false, // We'll process it separately
        skipProcessing: false,
        // Note: expo-camera doesn't directly support setting resolution,
        // but we'll resize during processing
      });

      if (!photo) {
        throw new Error('Failed to capture image');
      }

      // Process image: compress and prepare for upload
      const processed = await processCapturedImage(photo.uri, {
        quality: 0.87, // 87% JPEG quality (between 85-90%)
        maxWidth: resolution.width,
        maxHeight: resolution.height,
      });

      console.log('📸 Image captured:', {
        dimensions: `${processed.width}x${processed.height}`,
        size: `${(processed.size / (1024 * 1024)).toFixed(2)}MB`,
        quality: `${processed.quality}%`,
        useAsyncEndpoint: processed.shouldUseAsyncEndpoint,
      });

      // Navigate to validation screen with captured image
      // TODO: Pass image data via route params or Redux store
      router.push({
        pathname: '/spot-check/validate',
        params: {
          imageUri: processed.uri,
          imageBase64: processed.base64.substring(0, 100) + '...', // Truncate for params
          width: processed.width.toString(),
          height: processed.height.toString(),
          size: processed.size.toString(),
          useAsyncEndpoint: processed.shouldUseAsyncEndpoint.toString(),
        },
      });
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
          <TouchableOpacity
            style={styles.flipButton}
            onPress={toggleCameraFacing}
          >
            <Text style={styles.flipButtonText}>🔄 Flip</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.captureButton, isCapturing && styles.captureButtonDisabled]}
            onPress={handleCapture}
            disabled={isCapturing}
          >
            <View style={styles.captureButtonInner} />
          </TouchableOpacity>

          <View style={styles.placeholder} />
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
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    paddingBottom: Platform.OS === 'ios' ? 40 : 20,
  },
  flipButton: {
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 8,
  },
  flipButtonText: {
    color: '#fff',
    fontSize: 16,
  },
  captureButton: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#fff',
    borderWidth: 4,
    borderColor: '#007AFF',
    justifyContent: 'center',
    alignItems: 'center',
    marginHorizontal: 40,
  },
  captureButtonDisabled: {
    opacity: 0.5,
  },
  captureButtonInner: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#007AFF',
  },
  placeholder: {
    width: 80,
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

