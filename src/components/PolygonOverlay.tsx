import React from 'react';
import { View, StyleSheet, Dimensions } from 'react-native';
import Svg, { Polygon, G, Rect } from 'react-native-svg';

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
  showGuideFrame?: boolean; // Show the guide frame (square of action) for debugging
  displayedLayout?: { x: number; y: number; width: number; height: number }; // Actual displayed image position and size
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
  showGuideFrame = false, // Default to false, can be enabled for debugging
  displayedLayout, // Optional: actual displayed image layout (for resizeMode="contain")
}: PolygonOverlayProps) {
  // Always render if showGuideFrame is true, even without polygons
  if (!imageWidth || !imageHeight) {
    return null;
  }
  
  // If no polygons but guide frame is requested, still render SVG with just guide frame
  if ((!polygons || polygons.length === 0) && !showGuideFrame) {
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
    
    // Debug: Log first polygon's coordinates
    if (polygon === polygons[0] && polygons.length > 0) {
      const firstPointNorm = polygon.points[0];
      const firstPointPixel = [firstPointNorm[0] * imageWidth, firstPointNorm[1] * imageHeight];
      const lastPointNorm = polygon.points[polygon.points.length - 1];
      const lastPointPixel = [lastPointNorm[0] * imageWidth, lastPointNorm[1] * imageHeight];
      
      // Calculate polygon bounds
      const minX = Math.min(...polygon.points.map(p => p[0]));
      const maxX = Math.max(...polygon.points.map(p => p[0]));
      const minY = Math.min(...polygon.points.map(p => p[1]));
      const maxY = Math.max(...polygon.points.map(p => p[1]));
      
      console.log('🔍 [PolygonOverlay] First polygon analysis:', {
        pointCount: polygon.points.length,
        normalizedBounds: { minX, maxX, minY, maxY },
        pixelBounds: {
          minX: minX * imageWidth,
          maxX: maxX * imageWidth,
          minY: minY * imageHeight,
          maxY: maxY * imageHeight,
        },
        pixelSize: {
          width: (maxX - minX) * imageWidth,
          height: (maxY - minY) * imageHeight,
        },
        firstPoint: { normalized: firstPointNorm, pixel: firstPointPixel },
        lastPoint: { normalized: lastPointNorm, pixel: lastPointPixel },
        imageDimensions: { width: imageWidth, height: imageHeight },
      });
    }
    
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

  // For mobile: Use displayedLayout if provided, otherwise fill container
  // The displayedLayout should already account for resizeMode="contain" positioning
  let svgWidth: number | string;
  let svgHeight: number | string;
  let svgStyle: any;
  
  if (displayedLayout) {
    // Use the exact displayed image dimensions and position
    // This ensures perfect alignment on mobile
    svgWidth = displayedLayout.width;
    svgHeight = displayedLayout.height;
    svgStyle = {
      position: 'absolute' as const,
      left: displayedLayout.x,
      top: displayedLayout.y,
      width: displayedLayout.width,
      height: displayedLayout.height,
    };
    
    // REMOVED: Excessive logging - was causing thousands of logs per second
    // console.log('🔍 [PolygonOverlay] SVG layout:', {
    //   imageDimensions: { width: imageWidth, height: imageHeight },
    //   displayedLayout,
    //   svgSize: { width: svgWidth, height: svgHeight },
    //   viewBox: `0 0 ${imageWidth} ${imageHeight}`,
    //   aspectRatioImage: imageWidth / imageHeight,
    //   aspectRatioDisplayed: displayedLayout.width / displayedLayout.height,
    // });
  } else {
    // Fallback: fill container (shouldn't happen on mobile with proper setup)
    svgWidth = "100%";
    svgHeight = "100%";
    svgStyle = styles.svg;
  }

  return (
    <View style={[styles.container, containerStyle]} pointerEvents="none">
      <Svg
        width={svgWidth}
        height={svgHeight}
        viewBox={`0 0 ${imageWidth} ${imageHeight}`}
        preserveAspectRatio="xMidYMid meet"
        style={svgStyle}
      >
        <G>
          {/* Guide Frame (Square of Action) - for debugging/visualization */}
          {showGuideFrame && (
            <>
              <Rect
                x={imageWidth * 0.11}   // 11% from left (tray_builder style)
                y={imageHeight * 0.23}  // 23% from top
                width={imageWidth * 0.78}   // 78% of width
                height={imageHeight * 0.54}  // 54% of height
                fill="rgba(255, 140, 0, 0.15)"  // Slightly more visible orange fill
                stroke="#FF8C00"  // Orange, matching tray_builder
                strokeWidth={8}  // Thicker stroke for better visibility
                strokeDasharray="20,12"  // Bigger dashes
                opacity={0.95}
              />
              {/* Corner markers for better visibility - made bigger */}
              {[
                [imageWidth * 0.11, imageHeight * 0.23],
                [imageWidth * 0.11 + imageWidth * 0.78, imageHeight * 0.23],
                [imageWidth * 0.11 + imageWidth * 0.78, imageHeight * 0.23 + imageHeight * 0.54],
                [imageWidth * 0.11, imageHeight * 0.23 + imageHeight * 0.54],
              ].map(([x, y], idx) => (
                <Rect
                  key={`corner-${idx}`}
                  x={x - 15}  // Bigger offset
                  y={y - 15}
                  width={30}  // Bigger corner markers
                  height={30}
                  fill="#FF8C00"
                  stroke="#FFFFFF"
                  strokeWidth={3}  // Thicker border
                  opacity={0.95}
                />
              ))}
            </>
          )}
          
          {polygons && polygons.length > 0 && polygons.map((polygon, index) => {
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
    overflow: 'visible', // Allow SVG to extend if needed
  },
  svg: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
});

