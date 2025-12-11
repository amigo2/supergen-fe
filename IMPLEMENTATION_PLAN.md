# Implementation Plan - Validation Flow Updates

Based on the reference images, here are the required changes to match the expected flow:

## Summary of Changes

### ✅ Already Implemented
- Green guide overlay on camera screen
- Instruction text "Align tray with guide before you proceed"
- Basic validation results display
- Polygon overlay rendering

### ❌ Needs Implementation

---

## 1. Camera Screen (`camera.tsx`) - Button Changes

### Current State:
- Has circular capture button
- Has "Flip" button
- Missing "Cancel" button in footer
- Missing "Align & Scan" button

### Required Changes:
```typescript
// Footer buttons should be:
- "Cancel" (left, dark gray)
- "Align & Scan" (right, teal/green highlighted) - replaces circular capture button
- Remove "Flip" button (or move to header)
```

### Implementation:
1. Replace circular capture button with rectangular "Align & Scan" button
2. Add "Cancel" button on left side of footer
3. Style "Align & Scan" button with teal/green color (#00CED1 or similar)
4. Keep guide overlay and instruction text ✅

---

## 2. New Screen: Scanning Progress (`scanning.tsx`)

### New File Needed:
Create `app/spot-check/scanning.tsx`

### Features:
- Display captured tray image (no border)
- **Circular progress indicator** showing "X/Y" (e.g., "5/21")
- Progress arc animation
- Buttons:
  - "Cancel" (left)
  - "Loose" (center, green highlighted)
  - "Submit level" (right)

### Navigation:
- From: Camera screen (after capture)
- To: Validation results screen (after scanning completes)

### Implementation:
1. Create new screen component
2. Create circular progress indicator component
3. Simulate scanning progress (or use real validation progress)
4. Navigate to validation screen when complete

---

## 3. Validation Screen (`validate.tsx`) - Major Updates

### Current State:
- Shows validation results ✅
- Has "Retake Photo" and "Submit Validation" buttons ❌
- Missing many required buttons and fields

### Required Changes:

#### A. Add Tray Reference/Status Field
```typescript
// At top of screen, below header:
<TrayReferenceField>
  {hasCase ? "Tray Status: [status]" : "No case found for [instance]"}
</TrayReferenceField>
```

#### B. Update Issues Display
```typescript
// Current: Shows detected/missing instruments
// Required: Show with ⚠️ icon and status
<IssueItem>
  ⚠️ "#2 Universal Tibial Template" - "empty" or "resolved empty"
</IssueItem>
```

#### C. Update Button Layout
```typescript
// Current footer buttons:
- "Retake Photo" ❌
- "Submit Validation" ❌

// Required footer buttons:
- "Cancel" (left)
- "Loose Instruments" (center)
- "Rescan" (center-right, green when available)
- "Submit level" (right, green when all resolved)

// Additional buttons:
- "Resolve all" (above main buttons, next to issues section)
- "Show all instruments" (below issues list)
```

#### D. Add Resolved Status
```typescript
// When user resolves an issue:
- Change status from "empty" to "resolved empty"
- Update visual indicator
- Enable "Submit level" button (turn green)
```

#### E. Update Button States
```typescript
// "Submit level" button:
- Disabled/gray when issues unresolved
- Green/highlighted when all issues resolved

// "Rescan" button:
- Green/highlighted when available
- Navigates back to camera screen
```

---

## 4. New Components Needed

### A. Circular Progress Indicator
**File**: `src/components/CircularProgress.tsx`

```typescript
interface CircularProgressProps {
  current: number;
  total: number;
  size?: number;
  strokeWidth?: number;
  color?: string;
}
```

### B. Tray Reference Field
**File**: `src/components/TrayReferenceField.tsx`

```typescript
interface TrayReferenceFieldProps {
  instance: string;
  hasCase: boolean;
  status?: string;
}
```

### C. Issue Item Component
**File**: `src/components/IssueItem.tsx`

```typescript
interface IssueItemProps {
  name: string;
  status: 'empty' | 'resolved empty' | 'detected';
  onResolve: () => void;
}
```

---

## 5. State Management Updates

### Redux Slice Updates (`validationSlice.ts`)

Add new state:
```typescript
interface ValidationState {
  // ... existing fields
  resolvedIssues: string[]; // UUIDs of resolved instruments
  allResolved: boolean;
  scanningProgress: {
    current: number;
    total: number;
  } | null;
}
```

Add actions:
```typescript
- resolveIssue(uuid: string)
- resolveAllIssues()
- setScanningProgress(current: number, total: number)
- checkAllResolved()
```

---

## 6. Navigation Flow Updates

### Current Flow:
1. Tray Selection → Camera
2. Camera → Validation (direct)

### Required Flow:
1. Tray Selection → Camera (Align & Scan)
2. Camera → **Scanning Progress** (after capture)
3. Scanning Progress → Validation Results (after scanning)
4. Validation Results → Camera (Rescan) OR Submit

---

## 7. Button Styling

### Color Scheme:
- **Cancel**: Dark gray (#666 or #333)
- **Primary Action** (Align & Scan, Rescan, Submit when ready): Teal/Green (#00CED1 or #4CAF50)
- **Secondary Actions**: Standard blue (#007AFF)

### Button States:
- **Enabled**: Full opacity, normal color
- **Disabled**: 50% opacity, gray color
- **Highlighted/Ready**: Green/teal color, full opacity

---

## 8. Implementation Priority

### Phase 1: Critical (Match Reference Images)
1. ✅ Camera screen guide overlay (DONE)
2. ❌ Camera screen button changes ("Cancel" + "Align & Scan")
3. ❌ Create scanning progress screen
4. ❌ Update validation screen button layout
5. ❌ Add "Resolve all" functionality
6. ❌ Add resolved status display

### Phase 2: Important (Complete Flow)
7. ❌ Add "Loose Instruments" button
8. ❌ Add "Show all instruments" button
9. ❌ Add Tray Reference field
10. ❌ Update button states (green when ready)

### Phase 3: Polish
11. ❌ Add progress animations
12. ❌ Improve issue display with icons
13. ❌ Add "Rescan" functionality

---

## 9. Files to Create/Modify

### New Files:
- `app/spot-check/scanning.tsx` - Scanning progress screen
- `src/components/CircularProgress.tsx` - Progress indicator
- `src/components/TrayReferenceField.tsx` - Tray reference display
- `src/components/IssueItem.tsx` - Issue display component

### Files to Modify:
- `app/spot-check/camera.tsx` - Update buttons
- `app/spot-check/validate.tsx` - Major UI overhaul
- `src/stores/validationSlice.ts` - Add resolved state
- `src/services/validationService.ts` - Add rescan support

---

## 10. Key Differences from Current Implementation

| Feature | Current | Required |
|---------|---------|----------|
| Camera buttons | Circular capture + Flip | Cancel + Align & Scan |
| Scanning screen | None (direct to validation) | Progress screen with indicator |
| Validation buttons | Retake Photo + Submit | Cancel + Loose + Rescan + Submit level |
| Issue status | Present/Missing/Defect | Empty/Resolved empty |
| Resolve functionality | Individual only | Individual + "Resolve all" |
| Button states | Always enabled | Green when ready |
| Tray reference | Missing | Required field |

---

## Next Steps

1. Start with camera screen button changes (easiest)
2. Create scanning progress screen
3. Update validation screen layout
4. Add resolve functionality
5. Update button states and styling

