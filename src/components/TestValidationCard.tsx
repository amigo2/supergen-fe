import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Alert,
  ActivityIndicator,
  Image,
  Platform,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import Svg, { Polygon, Path, Text as SvgText, TSpan, Rect, G } from 'react-native-svg';
import { validationService } from '../services/validationService';
import { authService } from '../services/authService';
import { APP_CONFIG } from '../utils/config';
import PolygonOverlay from './PolygonOverlay';

interface TestValidationCardProps {
  selectedClient?: string;
}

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
  const imageRef = React.useRef<any>(null);

  // Calculate where the image is actually displayed (with resizeMode="contain")
  const calculateDisplayedLayout = (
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
    
    setDisplayedImageLayout({
      x: offsetX,
      y: offsetY,
      width: displayedWidth,
      height: displayedHeight,
    });
    
    console.log('📐 [TestValidationCard] Calculated displayed layout:', {
      container: { width: containerWidth, height: containerHeight },
      image: { width: imgWidth, height: imgHeight, aspect: imgAspect.toFixed(4) },
      displayed: { x: offsetX, y: offsetY, width: displayedWidth, height: displayedHeight },
    });
  };

  const pickImage = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        quality: 0.9,
        base64: false, // We'll convert to base64 manually
      });

      if (!result.canceled && result.assets[0]) {
        const uri = result.assets[0].uri;
        setImageUri(uri);
        setSelectedImage(uri);
        setValidationResults(null);
        setValidationError(null);
        
        // Try to get image dimensions immediately using Image.getSize
        Image.getSize(
          uri,
          (width, height) => {
            setImageDimensions({ width, height });
            console.log('✅ Image dimensions from getSize:', { width, height });
            
            // Recalculate displayed layout if we have container dimensions
            if (containerDimensions) {
              calculateDisplayedLayout(containerDimensions.width, containerDimensions.height, width, height);
            }
          },
          (error) => {
            console.warn('⚠️ Failed to get image size:', error);
          }
        );
      }
    } catch (error) {
      console.error('Error picking image:', error);
      Alert.alert('Error', 'Failed to pick image');
    }
  };

  const imageToBase64 = async (uri: string): Promise<string> => {
    try {
      // Use expo-file-system for React Native, or fetch for web
      if (Platform.OS === 'web') {
        const response = await fetch(uri);
        const blob = await response.blob();
        
        return new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onloadend = () => {
            const base64String = reader.result as string;
            // Remove data URL prefix if present
            const base64 = base64String.includes(',') 
              ? base64String.split(',')[1] 
              : base64String;
            resolve(base64);
          };
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        });
      } else {
        // For React Native, use expo-file-system
        const FileSystem = require('expo-file-system/legacy');
        const base64 = await FileSystem.readAsStringAsync(uri, {
          encoding: 'base64' as any,
        });
        return base64;
      }
    } catch (error) {
      console.error('Error converting image to base64:', error);
      throw error;
    }
  };

  const testWithImage = async () => {
    if (!selectedImage) {
      Alert.alert('Error', 'Please select an image first');
      return;
    }
    
    console.log('🧪 [TestValidationCard] Test with image:', {
      trayType,
      level,
      hasImage: !!selectedImage,
    });
    
    Alert.alert('Info', 'Image selected and ready for validation');
  };

  const runValidation = async () => {
    if (!selectedImage || !trayType) {
      Alert.alert('Error', 'Please select an image and enter tray type');
      return;
    }

    setIsProcessing(true);
    setValidationError(null);
    setValidationResults(null);
    setProgress('0:10');

    try {
      // Get auth token
      const stored = await authService.getStoredTokens();
      if (!stored || !stored.tokens?.accessToken) {
        throw new Error('Not authenticated. Please log in.');
      }

      // Convert image to base64
      console.log('🔄 [TestValidationCard] Converting image to base64...');
      const base64Image = await imageToBase64(selectedImage);
      console.log('✅ [TestValidationCard] Image converted, size:', (base64Image.length * 3) / 4 / 1024 / 1024, 'MB');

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
      const errorMessage = error?.message || 'Validation failed';
      setValidationError(errorMessage);
      Alert.alert('Validation Error', errorMessage);
    } finally {
      setIsProcessing(false);
    }
  };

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
          <TouchableOpacity
            style={styles.imagePickerButton}
            onPress={pickImage}
          >
            <Text style={styles.imagePickerButtonText}>
              📷 {selectedImage ? 'Change Image' : 'Select Image'}
            </Text>
          </TouchableOpacity>
          
          {imageUri && (
            <View style={styles.imagePreview}>
              <View 
                style={styles.imageContainer}
                onLayout={(e) => {
                  // Get container dimensions
                  const { width, height } = e.nativeEvent.layout;
                  if (width && height) {
                    setContainerDimensions({ width, height });
                    console.log('✅ Container dimensions:', { width, height });
                    
                    // Calculate displayed image layout if we have image dimensions
                    if (imageDimensions) {
                      calculateDisplayedLayout(width, height, imageDimensions.width, imageDimensions.height);
                    }
                  }
                }}
                onMouseEnter={() => {}} // Keep for web hover
                onMouseLeave={() => setHoveredPolygonIndex(null)}
              >
                <Image 
                  ref={imageRef}
                  source={{ uri: imageUri }} 
                  style={styles.previewImage}
                  onLoad={(e) => {
                    // Get image dimensions from the event
                    // React Native: dimensions are in nativeEvent.source
                    // Web: dimensions might be in nativeEvent.source or we need to get from Image element
                    const source = e.nativeEvent.source || {};
                    let width = source.width || e.nativeEvent.width;
                    let height = source.height || e.nativeEvent.height;
                    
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
                      if ((!width || !height) && e.target) {
                        const target = e.target as HTMLImageElement;
                        if (target?.naturalWidth && target?.naturalHeight) {
                          width = target.naturalWidth;
                          height = target.naturalHeight;
                        }
                      }
                    }
                    
                    if (width && height) {
                      setImageDimensions({ width, height });
                      console.log('✅ Image loaded with dimensions:', { width, height });
                      
                      // Recalculate displayed layout if we have container dimensions
                      if (containerDimensions) {
                        calculateDisplayedLayout(containerDimensions.width, containerDimensions.height, width, height);
                      }
                    } else {
                      console.warn('⚠️ Image loaded but dimensions not available, will use container dimensions');
                    }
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
                  
                  if (backendDims && imageDimensions && 
                      (backendDims.width !== imageDimensions.width || backendDims.height !== imageDimensions.height)) {
                    console.warn('⚠️ [TestValidationCard] Dimension mismatch! Backend:', backendDims, 'Detected:', imageDimensions);
                  }
                  
                  return finalDims && displayedImageLayout ? (
                    <PolygonOverlay
                      polygons={[]} // No polygons yet, just show guide frame
                      imageWidth={finalDims.width}
                      imageHeight={finalDims.height}
                      displayedLayout={displayedImageLayout}
                      containerStyle={styles.polygonOverlay}
                      showGuideFrame={true} // Always show guide frame
                    />
                  ) : null;
                })()}
                {/* Polygon Overlays using SVG */}
                {validationResults?.raw_results && validationResults.raw_results.length > 0 && imageDimensions && (
                  <Svg 
                    style={styles.polygonOverlay} 
                    pointerEvents={Platform.OS === 'web' ? 'auto' : 'none'}
                    width="100%" 
                    height="100%"
                    viewBox="0 0 1 1"
                    preserveAspectRatio="none"
                  >
                    {validationResults.raw_results.map((result: any, index: number) => {
                      // For debugging: show placeholder polygons even if empty
                      const hasPolygon = result.normalised_polygon && result.normalised_polygon.length > 0;
                      const isHovered = hoveredPolygonIndex === index;
                      
                      // If no polygon, create a small test polygon in the center for debugging
                      let polygonPoints: string;
                      if (!hasPolygon) {
                        // Create a small test rectangle in the center (10% of image size)
                        const centerX = 0.5;
                        const centerY = 0.5;
                        const size = 0.1; // 10% of image
                        polygonPoints = [
                          [centerX - size, centerY - size],
                          [centerX + size, centerY - size],
                          [centerX + size, centerY + size],
                          [centerX - size, centerY + size],
                        ].map(([x, y]) => `${x},${y}`).join(' ');
                      } else {
                        polygonPoints = result.normalised_polygon
                          .map((point: number[]) => `${point[0]},${point[1]}`)
                          .join(' ');
                      }
                      
                      // Default to green for debug/test purposes, highlight on hover
                      // Use dashed border for placeholder/test polygons
                      const fillColor = isHovered
                        ? 'rgba(16, 185, 129, 0.5)' // Bright green on hover
                        : !hasPolygon
                        ? 'rgba(255, 193, 7, 0.2)' // Yellow for placeholder/test polygons
                        : result.setting?.empty 
                        ? 'rgba(239, 68, 68, 0.3)' // Red for empty
                        : result.setting?.fitted
                        ? 'rgba(16, 185, 129, 0.3)' // Green for fitted
                        : 'rgba(16, 185, 129, 0.3)'; // Default green for test
                      
                      const strokeColor = isHovered
                        ? '#10b981' // Bright green border on hover
                        : !hasPolygon
                        ? '#ffc107' // Yellow border for placeholder
                        : result.setting?.empty
                        ? '#ef4444' // Red border
                        : result.setting?.fitted
                        ? '#10b981' // Green border
                        : '#10b981'; // Default green border
                      
                      const strokeWidth = isHovered ? '0.01' : '0.005';
                      
                      return (
                        <React.Fragment key={index}>
                          <Polygon
                            points={polygonPoints}
                            fill={fillColor}
                            stroke={strokeColor}
                            strokeWidth={strokeWidth}
                            strokeLinejoin="round"
                            strokeLinecap="round"
                            strokeDasharray={!hasPolygon ? '0.01,0.01' : undefined} // Dashed for placeholder
                            onPress={() => {
                              console.log('Polygon clicked:', index, result);
                            }}
                            {...(Platform.OS === 'web' ? {
                              onMouseEnter: () => setHoveredPolygonIndex(index),
                              onMouseLeave: () => setHoveredPolygonIndex(null),
                              style: { cursor: 'pointer' },
                            } : {})}
                          />
                          {/* Show slot number label for debugging - positioned at polygon center */}
                          {!hasPolygon && (
                            <SvgText
                              x="0.5"
                              y="0.5"
                              fontSize="0.02"
                              fill={strokeColor}
                              textAnchor="middle"
                              fontWeight="bold"
                              opacity={0.9}
                            >
                              <TSpan x="0.5" dy="0">Slot</TSpan>
                              <TSpan x="0.5" dy="0.025">{result.slot_index}</TSpan>
                            </SvgText>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </Svg>
                )}
                {/* Debug: Show polygon count even if empty */}
                {(!validationResults?.raw_results || validationResults.raw_results.length === 0) && validationResults && (
                  <View style={styles.debugOverlay}>
                    <Text style={styles.debugText}>
                      No polygons in results (0 slots detected)
                    </Text>
                  </View>
                )}
              </View>
              <Text style={styles.imageName} numberOfLines={1}>
                Image selected
                {validationResults?.raw_results && (
                  <Text style={styles.polygonCount}>
                    {' '}• {validationResults.raw_results.length} slots
                  </Text>
                )}
              </Text>
            </View>
          )}
        </View>

        {/* Action Buttons */}
        <View style={styles.buttonGroup}>
          <TouchableOpacity
            style={[styles.button, styles.buttonPrimary, (!selectedImage || isProcessing) && styles.buttonDisabled]}
            onPress={testWithImage}
            disabled={!selectedImage || isProcessing}
          >
            <Text style={styles.buttonText}>📷 Test with Image</Text>
          </TouchableOpacity>
          
          <TouchableOpacity
            style={[styles.button, styles.buttonSuccess, (!selectedImage || !trayType || isProcessing) && styles.buttonDisabled]}
            onPress={runValidation}
            disabled={!selectedImage || !trayType || isProcessing}
          >
            <Text style={styles.buttonText}>✅ Validate</Text>
          </TouchableOpacity>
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

                {validationResults.raw_results && validationResults.raw_results.length > 0 && (
                  <View style={styles.resultsList}>
                    {validationResults.raw_results.map((result: any, index: number) => (
                      <View key={index} style={styles.resultItem}>
                        <Text style={styles.slotIndex}>Slot {result.slot_index + 1}:</Text>
                        <View
                          style={[
                            styles.statusBadge,
                            result.setting?.empty ? styles.statusEmpty : styles.statusFilled,
                          ]}
                        >
                          <Text style={styles.statusText}>
                            {result.setting?.empty ? 'Empty' : 'Fitted'}
                          </Text>
                        </View>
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
      </View>
    </View>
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
      maxWidth: '95vw', // Even larger for web debugging
      minHeight: 600,
      maxHeight: '80vh', // Limit height so it doesn't take entire screen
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
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    marginBottom: 8,
    backgroundColor: '#fff',
    borderRadius: 8,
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
  statusText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#333',
  },
  uuid: {
    flex: 1,
    fontSize: 12,
    color: '#666',
    fontFamily: 'monospace',
  },
});
