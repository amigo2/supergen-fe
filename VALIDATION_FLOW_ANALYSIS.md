# Validation Flow Analysis - Based on Reference Images

## Expected Flow from Images

### Screen 1: Tray Alignment (Position Tray)
**Current State**: Step 1 "position tray" highlighted

**UI Elements**:
- Tray image with **green rectangular border** (guide overlay)
- Instruction text: **"Align tray with guide before you proceed"**
- Buttons:
  - **"Cancel"** (left, dark gray)
  - **"Align & Scan"** (right, teal/green highlighted)

**Current Implementation**: `camera.tsx`
- ✅ Has green guide overlay
- ✅ Has instruction text
- ❌ Missing "Align & Scan" button (currently just has capture button)
- ❌ Missing "Cancel" button in footer

---

### Screen 2: Scanning/Loading Progress
**Current State**: Step 1 still highlighted, but showing progress

**UI Elements**:
- Tray image (no border during scanning)
- **Large circular progress indicator** showing "5/21" (items scanned)
- Progress arc filling ~25% of circle
- Buttons:
  - **"Cancel"** (left)
  - **"Loose"** (center, green highlighted)
  - **"Submit level"** (right)

**Current Implementation**: Not implemented
- ❌ No scanning progress screen
- ❌ No progress indicator
- ❌ Missing "Loose" button functionality

---

### Screen 3: Validation Results - Issues Found
**Current State**: Step 2 "level checks" highlighted

**UI Elements**:
- Tray information section:
  - "Tray Reference" field: "No case found for CRLK-TRI 2-7PS-1041"
- Tray image (no border)
- **Issues section** with heading: "Please Confirm 2 UNIVERSAL TIBIAL TEMPLATES Have Been Placed in the Correctly Labelled Slots"
  - List of items:
    - "#2 Universal Tibial Template" with ⚠️ **"empty"** status
    - "#7 Universal Tibial Template" with ⚠️ **"empty"** status
- Buttons:
  - **"Cancel"** (left)
  - **"Loose Instruments"** (center)
  - **"Rescan"** (center-right, green highlighted)
  - **"Submit level"** (right)
  - **"Resolve all"** (above buttons, next to issues)
  - **"Show all instruments"** (below issues list)

**Current Implementation**: `validate.tsx`
- ✅ Shows validation results
- ✅ Shows detected/missing instruments
- ❌ Missing "Tray Reference" field
- ❌ Missing "Resolve all" button
- ❌ Missing "Show all instruments" button
- ❌ Missing "Loose Instruments" button
- ❌ Missing "Rescan" button
- ❌ Button layout doesn't match (currently has "Retake Photo" and "Submit Validation")

---

### Screen 4: Validation Results - Issues Resolved
**Current State**: Step 2 "level checks" still highlighted

**UI Elements**:
- Same as Screen 3, but:
  - "Tray Reference" changed to "Tray Status"
  - Items now show ⚠️ **"resolved empty"** instead of "empty"
  - **"Submit level"** button is now green/highlighted (ready to submit)

**Current Implementation**: `validate.tsx`
- ❌ No "resolved" status display
- ❌ No visual indication when all issues are resolved
- ❌ Submit button doesn't change state when resolved

---

## Required Changes

### 1. Camera Screen (`camera.tsx`)
**Changes Needed**:
- [ ] Replace capture button with **"Align & Scan"** button (teal/green)
- [ ] Add **"Cancel"** button in footer (left side)
- [ ] Keep green guide overlay ✅ (already done)
- [ ] Keep instruction text ✅ (already done)
- [ ] After capture, navigate to scanning progress screen (new screen)

### 2. New Screen: Scanning Progress (`scanning.tsx`)
**New File Needed**:
- [ ] Create new screen showing scanning progress
- [ ] Display circular progress indicator (e.g., "5/21")
- [ ] Show tray image (no border)
- [ ] Buttons:
  - "Cancel" (left)
  - "Loose" (center, green)
  - "Submit level" (right)
- [ ] After scanning completes, navigate to validation results

### 3. Validation Screen (`validate.tsx`)
**Changes Needed**:
- [ ] Add "Tray Reference" / "Tray Status" field at top
- [ ] Update button layout to match reference:
  - "Cancel" (left)
  - "Loose Instruments" (center)
  - "Rescan" (center-right, green when available)
  - "Submit level" (right, green when all resolved)
- [ ] Add "Resolve all" button above main buttons
- [ ] Add "Show all instruments" button below issues list
- [ ] Show "resolved empty" status when user resolves issues
- [ ] Highlight "Submit level" button when all issues resolved
- [ ] Remove "Retake Photo" button (replaced by "Rescan")
- [ ] Update issues display to show ⚠️ icon with status

### 4. Progress Indicator Component
**New Component Needed**:
- [ ] Create reusable circular progress indicator
- [ ] Show current/total (e.g., "5/21")
- [ ] Animate progress arc

---

## Button States and Colors

### Button Colors (from images):
- **Cancel**: Dark gray/blue
- **Primary Action** (Align & Scan, Rescan, Submit level when ready): Teal/Green
- **Secondary Actions**: Standard button style

### Button States:
- **"Submit level"**: 
  - Disabled/gray when issues unresolved
  - Green/highlighted when all issues resolved
- **"Rescan"**: Green/highlighted when available
- **"Resolve all"**: Appears when issues are present

---

## Navigation Flow

1. **Tray Selection** → **Camera (Align & Scan)**
2. **Camera** → **Scanning Progress** (after capture)
3. **Scanning Progress** → **Validation Results** (after scanning)
4. **Validation Results** → Can go back to **Camera (Rescan)** or **Submit**

---

## Missing Features

1. **Scanning Progress Screen**: Not implemented
2. **"Loose Instruments" functionality**: Not implemented
3. **"Resolve all" button**: Not implemented
4. **"Show all instruments" button**: Not implemented
5. **"Rescan" functionality**: Not implemented (currently "Retake Photo")
6. **Tray Reference/Status field**: Not implemented
7. **Resolved status display**: Not implemented
8. **Progress indicator component**: Not implemented

