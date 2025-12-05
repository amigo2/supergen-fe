# Updating the App Logo

To use your new logo (purple background with black symbol) as the app icon:

## Step 1: Prepare the Logo Image

1. Save the logo image you want to use (the purple background with black symbol)
2. The image should be:
   - **Square** (1024x1024 pixels recommended for best quality)
   - **PNG format** (transparent background preferred, or solid purple)
   - High resolution

## Step 2: Copy to Assets Folder

Copy your logo image to replace the icon files:

```bash
cd scalpel-mobile-app/assets

# Replace icon.png with your logo
# Make sure it's 1024x1024 pixels for best results
```

## Step 3: Generate All Required Sizes (Optional but Recommended)

For iOS and Android, you may want to generate multiple icon sizes. You can use:

- **Online tool**: https://www.appicon.co/
- **Expo tool**: `npx expo-optimize` (if available)
- **Manual**: Create 1024x1024 version and Expo will handle resizing

## Current Configuration

The app is configured to use:
- **App Name**: ScalpelAI
- **Icon**: `./assets/icon.png`
- **Splash Screen**: Uses the same icon with purple background (#8B5CF6)
- **Adaptive Icon (Android)**: Uses the same icon with purple background

## Quick Setup

If you have your logo saved as `logo.png` in the project root:

```bash
cd scalpel-mobile-app/assets
cp ../../logo.png icon.png
```

Then rebuild the app icons if needed.

