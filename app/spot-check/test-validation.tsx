import React from 'react';
import { View, StyleSheet, SafeAreaView, TouchableOpacity, Text, ScrollView } from 'react-native';
import { useRouter } from 'expo-router';
import { useAppSelector } from '../../src/hooks/useAppSelector';
import TestValidationCard from '../../src/components/TestValidationCard';

/**
 * Test Validation Screen
 * Allows testing validation with a selected image
 */
export default function TestValidationScreen() {
  const router = useRouter();
  const { selectedClient } = useAppSelector((state) => state.auth);

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      {/* Header with back button */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()}
        >
          <Text style={styles.backButtonText}>← Back</Text>
        </TouchableOpacity>
        <View style={styles.headerTitleContainer}>
          <Text style={styles.title}>Test Validation</Text>
        </View>
      </View>

      <ScrollView 
        style={styles.scrollView}
        contentContainerStyle={styles.scrollViewContent}
        showsVerticalScrollIndicator={true}
      >
        <TestValidationCard selectedClient={selectedClient} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderBottomWidth: 0,
    backgroundColor: '#fff',
    height: 48,
  },
  backButton: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginRight: 12,
  },
  backButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#14b8a6',
  },
  headerTitleContainer: {
    flex: 1,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: '#18181b',
    lineHeight: 32,
  },
  scrollView: {
    flex: 1,
  },
  scrollViewContent: {
    padding: 0,
    paddingBottom: 40, // Extra padding at bottom to ensure content is fully visible
  },
});

