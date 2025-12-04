import { View, Image, StyleSheet, ImageStyle } from 'react-native';

interface ScalpelLogoProps {
  size?: number;
  style?: ImageStyle;
}

/**
 * Scalpel Logo Component
 * Uses the Scalpel branding logo image
 */
export default function ScalpelLogo({ size = 120, style }: ScalpelLogoProps) {
  return (
    <View style={styles.container}>
      <Image
        source={require('../../assets/scalpel-logo.png')}
        style={[
          {
            width: size,
            height: size,
            resizeMode: 'contain',
          },
          style,
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
