import * as ImageManipulator from 'expo-image-manipulator';
import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { APP_CONFIG } from './config';

/**
 * Image utilities for Phase 1
 * Handles high-resolution capture, compression, and size management
 * 
 * Requirements:
 * - Target resolution: 4032x3024 (12MP) - optimal balance
 * - Maximum resolution: 5472x3648 (20MP) - best quality
 * - JPEG quality: 85-90% (not 80%) to preserve ML inference detail
 * - Minimum resolution: 3024x2268 (7MP) - ML models require high resolution
 * - Size management: Route to async endpoint if >5MB base64, blocking if <5MB
 */

export interface ImageCaptureOptions {
  quality?: number; // JPEG quality (85-90%)
  maxWidth?: number;
  maxHeight?: number;
  compress?: boolean;
}

export interface ProcessedImage {
  uri: string;
  base64: string;
  width: number;
  height: number;
  size: number; // Size in bytes
  quality: number;
  shouldUseAsyncEndpoint: boolean; // >5MB base64
}

/**
 * Get optimal camera resolution based on network speed
 * - 5G/WiFi: Use full resolution (4032x3024 or 5472x3648)
 * - 4G: Use high resolution (4032x3024) or medium (3024x2268) if bandwidth limited
 * 
 * NOTE: For local inference, this is not used - full quality is always used.
 * This function is only relevant for cloud/Lambda inference.
 */
export function getOptimalResolution(networkType: 'wifi' | '4g' | '5g' | 'unknown'): {
  width: number;
  height: number;
} {
  // TODO: Re-enable when cloud inference strategy is decided
  // For now, always return max resolution - cloud processing will be handled separately
  // switch (networkType) {
  //   case 'wifi':
  //   case '5g':
  //     // Maximum resolution - best quality (20MP)
  //     return { width: 5472, height: 3648 }; // 20MP maximum
  //   case '4g':
  //     // High resolution - good quality (12MP)
  //     return { width: 4032, height: 3024 }; // 12MP
  //   case 'unknown':
  //   default:
  //     // Default to maximum resolution
  //     return { width: 5472, height: 3648 }; // 20MP maximum
  // }
  
  // Always return max resolution - cloud processing will be handled via S3 or other strategy
  return { width: 5472, height: 3648 }; // 20MP maximum
}

/**
 * Process captured image: compress and prepare for upload
 * Ensures image meets ML model requirements and size constraints
 */
export async function processCapturedImage(
  imageUri: string,
  options: ImageCaptureOptions = {}
): Promise<ProcessedImage> {
  // ✅ LOCAL INFERENCE: Use full quality (no compression, no resizing)
  // ✅ CLOUD INFERENCE: Use optimized quality for upload size
  const isLocal = APP_CONFIG.isLocalInference();
  
  const quality = isLocal ? 1.0 : (options.quality ?? 0.87); // Full quality for local, 87% for cloud
  const maxWidth = isLocal ? 99999 : (options.maxWidth ?? 4032); // No max width limit for local
  const maxHeight = isLocal ? 99999 : (options.maxHeight ?? 3024); // No max height limit for local

  // Load image to get original dimensions
  const imageInfo = await ImageManipulator.manipulateAsync(
    imageUri,
    [], // No manipulation yet, just get info
    { format: ImageManipulator.SaveFormat.JPEG }
  );

  // ✅ LOCAL INFERENCE: Skip all processing - use original image at full quality
  if (isLocal) {
    console.log('✅ [imageUtils] LOCAL MODE: Using original image at full quality (no compression/resizing)');
    console.log('📐 [imageUtils] Original resolution:', `${imageInfo.width}x${imageInfo.height}`);
    
    // Read original image as base64 without any processing
    const base64 = await imageToBase64(imageUri);
    
    const sizeMB = (base64.length * 3) / 4 / (1024 * 1024);
    
    return {
      uri: imageUri,
      base64,
      width: imageInfo.width,
      height: imageInfo.height,
      size: base64.length * 3 / 4, // Approximate size in bytes
      quality: 100, // Full quality
      shouldUseAsyncEndpoint: sizeMB > 5, // Still check size for endpoint routing
    };
  }
  
  // ✅ CLOUD INFERENCE: Apply compression and resizing for upload optimization
  // Calculate resize if needed
  // Strategy: Ensure minimum resolution for ML models, then resize to optimal if larger
  // CRITICAL: ML models require minimum 3024x2268 (7MP) for accurate inference
  const minWidth = 3024;
  const minHeight = 2268;
  
  let resizeWidth = imageInfo.width;
  let resizeHeight = imageInfo.height;
  const aspectRatio = imageInfo.width / imageInfo.height;

  // PRIORITY 1: Upscale if below minimum resolution (required for ML models)
  // This handles cases where expo-camera captures at preview resolution instead of max photo resolution
  if (imageInfo.width < minWidth || imageInfo.height < minHeight) {
    console.warn('⚠️ [imageUtils] Image below minimum resolution, upscaling:', {
      original: `${imageInfo.width}x${imageInfo.height}`,
      minimum: `${minWidth}x${minHeight}`,
      note: 'expo-camera may have captured at preview resolution. Upscaling to meet ML model requirements.',
    });
    
    // Upscale to minimum while maintaining aspect ratio
    if (aspectRatio > (minWidth / minHeight)) {
      // Wider than minimum aspect - use minWidth
      resizeWidth = minWidth;
      resizeHeight = Math.round(resizeWidth / aspectRatio);
    } else {
      // Taller than minimum aspect - use minHeight
      resizeHeight = minHeight;
      resizeWidth = Math.round(resizeHeight * aspectRatio);
    }
    
    console.log('✅ [imageUtils] Upscaled to minimum:', {
      original: `${imageInfo.width}x${imageInfo.height}`,
      upscaled: `${resizeWidth}x${resizeHeight}`,
    });
  }
  
  // PRIORITY 2: Downscale if larger than optimal resolution (for upload size management)
  // This preserves maximum quality while allowing compression for upload
  if (resizeWidth > maxWidth || resizeHeight > maxHeight) {
    if (resizeWidth > resizeHeight) {
      // Landscape: constrain by width
      resizeWidth = Math.min(resizeWidth, maxWidth);
      resizeHeight = Math.round(resizeWidth / aspectRatio);
    } else {
      // Portrait: constrain by height
      resizeHeight = Math.min(resizeHeight, maxHeight);
      resizeWidth = Math.round(resizeHeight * aspectRatio);
    }
    
    // Ensure we don't go below minimum after downscaling
    if (resizeWidth < minWidth || resizeHeight < minHeight) {
      const currentAspect = resizeWidth / resizeHeight;
      const minAspect = minWidth / minHeight;
      
      if (currentAspect > minAspect) {
        resizeWidth = minWidth;
        resizeHeight = Math.round(resizeWidth / currentAspect);
      } else {
        resizeHeight = minHeight;
        resizeWidth = Math.round(resizeHeight * currentAspect);
      }
    }
  }
  
  // Log resize decision
  if (resizeWidth !== imageInfo.width || resizeHeight !== imageInfo.height) {
    console.log('📐 [imageUtils] CLOUD MODE: Resizing image:', {
      original: `${imageInfo.width}x${imageInfo.height}`,
      resized: `${resizeWidth}x${resizeHeight}`,
      maxTarget: `${maxWidth}x${maxHeight}`,
    });
  } else {
    console.log('✅ [imageUtils] CLOUD MODE: Keeping original resolution:', `${imageInfo.width}x${imageInfo.height}`);
  }

  // Compress image with quality 85-90% (for cloud upload)
  const manipulated = await ImageManipulator.manipulateAsync(
    imageUri,
    resizeWidth !== imageInfo.width || resizeHeight !== imageInfo.height
      ? [{ resize: { width: resizeWidth, height: resizeHeight } }]
      : [],
    {
      compress: quality,
      format: ImageManipulator.SaveFormat.JPEG,
    }
  );

  // Convert to base64
  const base64 = await imageToBase64(manipulated.uri);

  // Calculate size
  const size = base64.length; // Base64 string length (approximate)
  const sizeInBytes = Math.round((size * 3) / 4); // Approximate binary size

  // Determine if we should use async endpoint (>5MB base64)
  const sizeInMB = sizeInBytes / (1024 * 1024);
  const shouldUseAsyncEndpoint = sizeInMB > 5;

  return {
    uri: manipulated.uri,
    base64,
    width: manipulated.width,
    height: manipulated.height,
    size: sizeInBytes,
    quality: quality * 100, // Convert to percentage
    shouldUseAsyncEndpoint,
  };
}

/**
 * Convert image URI to base64 string
 */
async function imageToBase64(uri: string): Promise<string> {
  if (Platform.OS === 'web') {
    // For web, use fetch to get blob and convert
    const response = await fetch(uri);
    const blob = await response.blob();
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64 = reader.result as string;
        // Remove data URL prefix
        const base64Data = base64.split(',')[1] || base64;
        resolve(base64Data);
      };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  } else {
    // For native, use expo-file-system
    try {
      // In expo-file-system v19, encoding is specified as a string literal
      // The API accepts 'utf8' or 'base64' as string values
      const base64 = await FileSystem.readAsStringAsync(uri, {
        encoding: 'base64',
      } as any);
      return base64;
    } catch (error) {
      console.error('Failed to read file as base64:', error);
      throw new Error('Failed to convert image to base64');
    }
  }
}

/**
 * Get network type for adaptive resolution
 */
export async function getNetworkType(): Promise<'wifi' | '4g' | '5g' | 'unknown'> {
  try {
    const NetInfo = await import('@react-native-community/netinfo');
    const state = await NetInfo.fetch();
    
    if (state.type === 'wifi') {
      return 'wifi';
    }
    
    if (state.type === 'cellular') {
      // Try to detect 5G vs 4G (this is approximate)
      // In practice, you might need more sophisticated detection
      return state.details?.cellularGeneration === '5g' ? '5g' : '4g';
    }
    
    return 'unknown';
  } catch (error) {
    console.warn('Failed to get network type:', error);
    return 'unknown';
  }
}

