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
import { validationService } from '../services/validationService';
import { authService } from '../services/authService';
import { APP_CONFIG } from '../utils/config';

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
              <Image source={{ uri: imageUri }} style={styles.previewImage} />
              <Text style={styles.imageName} numberOfLines={1}>
                Image selected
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
  },
  previewImage: {
    width: 200,
    height: 200,
    borderRadius: 8,
    marginBottom: 8,
    resizeMode: 'cover',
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
