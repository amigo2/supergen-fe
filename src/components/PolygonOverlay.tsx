import React from 'react';
import { View, StyleSheet, Dimensions } from 'react-native';
import Svg, { Polygon, G, Rect, Text as SvgText } from 'react-native-svg';

export interface PolygonData {
  points: Array<[number, number]>; // Normalized coordinates (0-1)
  color?: string;
  uuid?: string;
  status?: 'detected' | 'missing' | 'empty';
  label?: string; // Optional label to display (e.g. index or score)
}

interface PolygonOverlayProps {
  polygons: PolygonData[];
  imageWidth: number;
  imageHeight: number;
  containerStyle?: any;
  showGuideFrame?: boolean; // Show the guide frame (square of action) for debugging
  showLabels?: boolean; // Show labels for each polygon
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
  showLabels = true, // Default to true for better feedback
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

    // Use a simpler check that doesn't trigger lint errors
    const layoutKey = `${displayedLayout.x}-${displayedLayout.y}-${displayedLayout.width}-${displayedLayout.height}`;
    if ((global as any).lastLoggedLayout !== layoutKey) {
      console.log('🔍 [PolygonOverlay] SVG layout updated:', {
        imageAspect: (imageWidth / imageHeight).toFixed(2),
        containerAspect: (displayedLayout.width / displayedLayout.height).toFixed(2),
        layout: displayedLayout,
        viewBox: `0 0 ${imageWidth} ${imageHeight}`
      });
      (global as any).lastLoggedLayout = layoutKey;
    }
  } else {
    // Fallback: fill container (shouldn't happen on mobile with proper setup)
    svgWidth = "100%";
    svgHeight = "100%";
    svgStyle = styles.svg;
  }

  // Standard Tray Guide Frame (Fixed Aspect Ratio 1.92)
  // Ensures the guide frame always looks like a Tray, regardless of image aspect ratio.
  const getGuideFrame = () => {
    const TARGET_ASPECT = 1.9259; // Standard Tray Aspect Ratio

    // Attempt to use 85% of image width
    let width = imageWidth * 0.85;
    let height = width / TARGET_ASPECT;

    // If height is too tall (overlaps vertical margins), constrain by height
    if (height > imageHeight * 0.75) {
      height = imageHeight * 0.75;
      width = height * TARGET_ASPECT;
    }

    const x = (imageWidth - width) / 2;
    const y = (imageHeight - height) / 2;

    // Log the guide frame for debugging
    if ((global as any).lastLoggedGuideFrame !== JSON.stringify({ imageWidth, imageHeight })) {
      console.log('📐 [PolygonOverlay] Guide Frame:', {
        image: `${imageWidth}x${imageHeight}`,
        aspect: (imageWidth / imageHeight).toFixed(2),
        frame: { x: x.toFixed(1), y: y.toFixed(1), w: width.toFixed(1), h: height.toFixed(1) }
      });
      (global as any).lastLoggedGuideFrame = JSON.stringify({ imageWidth, imageHeight });
    }

    return { x, y, width, height };
  };

  const guideFrame = getGuideFrame();

  // Dynamic stroke width based on resolution (Reference: 8px on 4032w = 0.002)
  const dynamicStrokeWidth = Math.max(3, imageWidth * 0.002);
  const dynamicDash = `${Math.max(12, imageWidth * 0.006)},${Math.max(8, imageWidth * 0.004)}`;
  const cornerSize = Math.max(24, imageWidth * 0.015);

  return (
    <View style={[styles.container, containerStyle]} pointerEvents="none">
      <Svg
        width={svgWidth}
        height={svgHeight}
        viewBox={`0 0 ${imageWidth} ${imageHeight}`}
        preserveAspectRatio="none"
        style={svgStyle}
      >
        <G>
          {/* Guide Frame (Square of Action) - Standardized Aspect Ratio */}
          {showGuideFrame && (
            <>
              <Rect
                x={guideFrame.x}
                y={guideFrame.y}
                width={guideFrame.width}
                height={guideFrame.height}
                fill="rgba(255, 140, 0, 0.15)" // Slightly more visible like original
                stroke="#FF8C00"
                strokeWidth={dynamicStrokeWidth}
                strokeDasharray={dynamicDash}
                opacity={0.95}
              />
              {/* Corner markers */}
              {[
                [guideFrame.x, guideFrame.y],
                [guideFrame.x + guideFrame.width, guideFrame.y],
                [guideFrame.x + guideFrame.width, guideFrame.y + guideFrame.height],
                [guideFrame.x, guideFrame.y + guideFrame.height],
              ].map(([x, y], idx) => {
                const offset = cornerSize / 2;
                return (
                  <Rect
                    key={`corner-${idx}`}
                    x={x - offset}
                    y={y - offset}
                    width={cornerSize}
                    height={cornerSize}
                    fill="#FF8C00"
                    stroke="#FFFFFF"
                    strokeWidth={dynamicStrokeWidth * 0.5}
                    opacity={1}
                  />
                );
              })}
            </>
          )}



          {polygons && polygons.length > 0 && polygons.map((polygon, index) => {
            const points = convertPolygon(polygon);
            const color = getColor(polygon);

            // Dynamic stroke width for the polygons themselves
            const polyStrokeWidth = Math.max(2, imageWidth * 0.0015);

            // Calculate centroid for label placement
            let centerX = 0, centerY = 0;
            if (polygon.points.length > 0) {
              polygon.points.forEach(([x, y]) => {
                centerX += x;
                centerY += y;
              });
              centerX = (centerX / polygon.points.length) * imageWidth;
              centerY = (centerY / polygon.points.length) * imageHeight;
            }

            return (
              <G key={`${polygon.uuid || 'poly'}-${index}`}>
                <Polygon
                  points={points}
                  fill={color}
                  fillOpacity={0.4}
                  stroke={color}
                  strokeWidth={polyStrokeWidth}
                  strokeOpacity={1.0}
                />
                {(showLabels || polygon.label) && polygon.label && (
                  <SvgText
                    x={centerX}
                    y={centerY}
                    fill="#FFFFFF"
                    fontSize={Math.max(12, imageWidth * 0.015)}
                    fontWeight="bold"
                    textAnchor="middle"
                    alignmentBaseline="middle"
                    stroke="rgba(0,0,0,0.5)"
                    strokeWidth={1}
                  >
                    {polygon.label}
                  </SvgText>
                )}
              </G>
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

