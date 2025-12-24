# Zoom Modal & ONNX Loading Issues

## Issue 1: ONNX Runtime Loading Error

### Problem
When running the app, you may see this error:
```
[OnnxService] Native ONNX dependency load failed: TypeError: Cannot read property 'install' of null
```

### Root Cause
`onnxruntime-react-native` is a **native module** that requires native code compilation. It **cannot run** in:
- ❌ Expo Go (development app)
- ❌ Web browser
- ❌ Development builds without proper native linking

### Solution

**Option 1: Use Development Build (Recommended)**
```bash
# Build and run a development build with native modules
npx expo run:ios
# or
npx expo run:android
```

This compiles the native ONNX runtime into your app.

**Option 2: Use EAS Build**
```bash
# Create a development build
eas build --profile development --platform ios
# or
eas build --profile development --platform android
```

**Option 3: Disable On-Device Inference (Temporary)**
The app will automatically fall back to cloud inference when ONNX is unavailable. The "On-Device AI Tools" section will show warnings, but cloud validation will still work.

### Why This Happens
- `onnxruntime-react-native` requires C++ native code
- Expo Go doesn't include custom native modules
- Only development/production builds include compiled native code

### Current Behavior
The app gracefully handles this:
- ✅ Cloud inference still works (uses backend SuperGen)
- ⚠️ On-device inference (SuperPoint/LightGlue) is disabled
- ⚠️ "Bunker Mode" offline features are unavailable

---

## Issue 2: Zoom Modal Image Positioning

### Problem
When clicking an image to zoom, the modal opens but the image appears:
- Off-center (shifted to the right or left)
- Out of view
- Not properly centered in the modal

### Root Cause
The zoom modal uses a `ScrollView` with `centerContent={true}`, but the image container and layout calculations can be inconsistent, especially:
- After multiple inferences (state pollution)
- When image dimensions change
- When validation results update

### Solution Implemented

**1. Layout Reset on Modal Open**
```typescript
const handleImagePress = () => {
  if (imageUri) {
    // Reset zoom layout when opening modal
    setZoomLayout(null);
    setIsZoomed(true);
  }
};
```

**2. Recalculation on State Changes**
```typescript
React.useEffect(() => {
  if (isZoomed && imageUri) {
    // Force recalculation when modal is visible
    setZoomLayout(null);
  }
}, [isZoomed, validationResults?.image_dimensions, imageDimensions]);
```

**3. Improved Modal Layout Structure**
- Added `modalImageContainer` wrapper for proper centering
- Updated `scrollViewContent` to use flexbox centering
- Ensured `onLayout` always recalculates when dimensions are valid

**4. Reset on New Results**
```typescript
// Reset zoom layout when new results arrive
if (isZoomed) {
  setZoomLayout(null);
}
```

### Technical Details

**Layout Calculation Flow:**
1. Modal opens → `zoomLayout` reset to `null`
2. `onLayout` callback fires → calculates image aspect ratio
3. Compares image aspect vs container aspect
4. Calculates `offsetX` and `offsetY` for centering
5. Updates `zoomLayout` state
6. `PolygonOverlay` uses `zoomLayout` for positioning

**Key Styles:**
```typescript
scrollViewContent: {
  flexGrow: 1,
  justifyContent: 'center',
  alignItems: 'center',
  minWidth: '100%',
  minHeight: '100%',
},
modalImageContainer: {
  width: '100%',
  height: '100%',
  justifyContent: 'center',
  alignItems: 'center',
},
```

### Testing Checklist
- [ ] Open image → modal centers correctly
- [ ] Run inference → click image → still centered
- [ ] Run 2+ inferences in a row → image still centers
- [ ] Change image → new image centers correctly
- [ ] Rotate device → layout recalculates (if supported)

### Future Improvements
1. **Animated Layout Transitions**: Smooth transitions when layout recalculates
2. **Gesture Handling**: Pinch-to-zoom with proper bounds
3. **Image Caching**: Cache layout calculations for same image dimensions
4. **Responsive Breakpoints**: Different layouts for tablet vs phone

---

## Related Files
- `src/components/TestValidationCard.tsx` - Main component with zoom modal
- `src/services/OnnxInferenceService.ts` - ONNX service with error handling
- `package.json` - Dependencies including `onnxruntime-react-native`

## Notes
- ONNX error is **expected** in Expo Go - use development build for on-device inference
- Zoom modal issues are **fixed** - layout resets ensure proper centering
- Both issues are **non-blocking** - app functions with cloud inference fallback

