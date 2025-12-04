import { View, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

interface GradientBackgroundProps {
  children: React.ReactNode;
  style?: any;
}

export default function GradientBackground({ children, style }: GradientBackgroundProps) {
  // Try to use LinearGradient if available, otherwise fall back to solid color
  try {
    return (
      <LinearGradient
        colors={['#9333EA', '#EC4899']} // Purple to Pink gradient
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.gradient, style]}
      >
        {children}
      </LinearGradient>
    );
  } catch (error) {
    // Fallback to solid purple if LinearGradient not available
    return (
      <View style={[styles.fallback, style]}>
        {children}
      </View>
    );
  }
}

const styles = StyleSheet.create({
  gradient: {
    flex: 1,
  },
  fallback: {
    flex: 1,
    backgroundColor: '#9333EA', // Solid purple fallback
  },
});

