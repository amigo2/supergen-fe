import { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { useAppSelector } from '../../src/hooks/useAppSelector';
import { useAppDispatch } from '../../src/hooks/useAppDispatch';
import CircularProgress from '../../src/components/CircularProgress';
import { setValidationLoading, setValidationResults } from '../../src/stores/validationSlice';
import { validationService } from '../../src/services/validationService';

/**
 * Scanning Progress Screen
 * Shows progress while validation is running
 * 
 * Features:
 * - Displays captured tray image
 * - Circular progress indicator
 * - Buttons: Cancel, Loose, Submit level
 */
export default function ScanningScreen() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { selectedTray, selectedLevel } = useAppSelector((state) => state.tray);
  const { imageUri, imageBase64 } = useAppSelector((state) => state.validation);
  const [scanningProgress, setScanningProgress] = useState({ current: 0, total: 21 });
  const [isScanning, setIsScanning] = useState(true);

  // Run validation when screen loads
  useEffect(() => {
    if (!imageBase64 || !selectedTray || selectedLevel === null) {
      // Missing required data, navigate to validate page (which will show error)
      console.warn('⚠️ [ScanningScreen] Missing required data, navigating to validate page');
      router.replace('/spot-check/validate');
      return;
    }

    // Start validation immediately
    runValidation();

    // Simulate progress updates while validation is running
    // This provides visual feedback during the validation process
    const progressInterval = setInterval(() => {
      setScanningProgress((prev) => {
        // Stop at total - validation will complete and navigate
        if (prev.current >= prev.total) {
          clearInterval(progressInterval);
          return prev;
        }
        return { ...prev, current: prev.current + 1 };
      });
    }, 200); // Update every 200ms

    return () => clearInterval(progressInterval);
  }, []);

  const runValidation = async () => {
    if (!imageBase64 || !selectedTray || selectedLevel === null) {
      console.warn('⚠️ [ScanningScreen] Missing required data for validation');
      router.replace('/spot-check/validate');
      return;
    }

    console.log('🔄 [ScanningScreen] Starting validation...');
    dispatch(setValidationLoading(true));

    try {
      const response = await validationService.runValidation({
        tray_type: selectedTray.id,
        instance: undefined,
        level: selectedLevel.toString(),
        image_data: imageBase64,
        hardware_type: 'mobile',
      });

      console.log('✅ [ScanningScreen] Validation complete, navigating to results');
      dispatch(setValidationResults(response.validation_results));
      dispatch(setValidationLoading(false));
      setIsScanning(false);
      
      // Navigate to validation results immediately when complete
      // Use replace to prevent going back to scanning page
      router.replace('/spot-check/validate');
    } catch (error: any) {
      console.error('🔴 [ScanningScreen] Validation error:', error);
      dispatch(setValidationLoading(false));
      setIsScanning(false);
      
      // On error, navigate to validation screen to show error
      // The validate screen will handle displaying the error
      router.replace('/spot-check/validate');
    }
  };

  const handleCancel = () => {
    router.back();
  };

  const handleLoose = () => {
    // TODO: Implement loose instruments check
    Alert.alert('Loose Instruments', 'This feature will be implemented');
  };

  const handleSubmitLevel = () => {
    // Navigate to validation screen even if scanning not complete
    router.replace('/spot-check/validate');
  };

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={handleCancel}>
          <Text style={styles.cancelButton}>Cancel</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Scanning Tray</Text>
        <View style={styles.placeholder} />
      </View>

      {/* Tray Image */}
      {imageUri && (
        <View style={styles.imageContainer}>
          <Image 
            source={{ uri: imageUri }} 
            style={styles.image} 
            resizeMode="contain"
          />
        </View>
      )}

      {/* Progress Indicator */}
      <View style={styles.progressContainer}>
        <CircularProgress
          current={scanningProgress.current}
          total={scanningProgress.total}
          size={200}
          strokeWidth={12}
          color="#00CED1"
        />
        {isScanning && (
          <Text style={styles.progressLabel}>Processing...</Text>
        )}
      </View>

      {/* Footer Buttons */}
      <View style={styles.footer}>
        <TouchableOpacity
          style={styles.footerButton}
          onPress={handleCancel}
        >
          <Text style={styles.footerButtonText}>Cancel</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.footerButton, styles.looseButton]}
          onPress={handleLoose}
        >
          <Text style={[styles.footerButtonText, styles.looseButtonText]}>Loose</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.footerButton, styles.submitButton]}
          onPress={handleSubmitLevel}
        >
          <Text style={styles.footerButtonText}>Submit level</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    paddingTop: 50,
  },
  cancelButton: {
    fontSize: 16,
    color: '#fff',
    fontWeight: '600',
  },
  title: {
    fontSize: 18,
    fontWeight: '600',
    color: '#fff',
  },
  placeholder: {
    width: 60,
  },
  imageContainer: {
    flex: 1,
    margin: 20,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: '#1a1a1a',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  progressContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 20,
  },
  progressLabel: {
    marginTop: 16,
    fontSize: 16,
    color: '#fff',
    fontWeight: '600',
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    paddingBottom: 40,
    gap: 12,
  },
  footerButton: {
    flex: 1,
    backgroundColor: 'rgba(102, 102, 102, 0.8)',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignItems: 'center',
  },
  footerButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  looseButton: {
    backgroundColor: '#00CED1', // Teal/green
  },
  looseButtonText: {
    color: '#fff',
  },
  submitButton: {
    backgroundColor: 'rgba(102, 102, 102, 0.8)',
  },
});

