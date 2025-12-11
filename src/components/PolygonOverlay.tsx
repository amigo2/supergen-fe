import React from 'react';
import { View, StyleSheet, Dimensions } from 'react-native';
import Svg, { Polygon, G } from 'react-native-svg';

export interface PolygonData {
  points: Array<[number, number]>; // Normalized coordinates (0-1)
  color?: string;
  uuid?: string;
  status?: 'detected' | 'missing' | 'empty';
}

interface PolygonOverlayProps {
  polygons: PolygonData[];
  imageWidth: number;
  imageHeight: number;
  containerStyle?: any;
}

/**
 * PolygonOverlay component renders polygons over an image.
 * Converts normalized coordinates (0-1) to pixel coordinates.
 */
export default function PolygonOverlay({
  polygons,
  imageWidth,
  imageHeight,
  containerStyle,
}: PolygonOverlayProps) {
  if (!polygons || polygons.length === 0 || !imageWidth || !imageHeight) {
    return null;
  }

  // Convert normalized polygon points to pixel coordinates
  const convertPolygon = (polygon: PolygonData): string => {
    const points = polygon.points
      .map(([x, y]) => {
        // Convert normalized (0-1) to pixel coordinates
        const pixelX = x * imageWidth;
        const pixelY = y * imageHeight;
        return `${pixelX},${pixelY}`;
      })
      .join(' ');
    return points;
  };

  // Get color based on status
  const getColor = (polygon: PolygonData): string => {
    if (polygon.color) return polygon.color;
    
    switch (polygon.status) {
      case 'detected':
        return '#4CAF50'; // Green
      case 'missing':
        return '#F44336'; // Red
      case 'empty':
        return '#FF9800'; // Orange
      default:
        return '#2196F3'; // Blue
    }
  };

  return (
    <View style={[styles.container, containerStyle]}>
      <Svg
        width={imageWidth}
        height={imageHeight}
        style={styles.svg}
      >
        <G>
          {polygons.map((polygon, index) => {
            const points = convertPolygon(polygon);
            const color = getColor(polygon);
            
            return (
              <Polygon
                key={polygon.uuid || index}
                points={points}
                fill={color}
                fillOpacity={0.3}
                stroke={color}
                strokeWidth={2}
                strokeOpacity={0.8}
              />
            );
          })}
        </G>
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    pointerEvents: 'none', // Allow touches to pass through
  },
  svg: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
});

