# EAS iOS Deployment Guide

This guide will help you deploy the Scalpel Mobile App to iOS using Expo Application Services (EAS).

## Prerequisites

1. **Expo Account**: Sign up at https://expo.dev if you don't have an account
2. **Apple Developer Account**: Required for App Store distribution
3. **EAS CLI**: Already installed globally

## Step 1: Login to EAS

```bash
cd scalpel-mobile-app
eas login
```

## Step 2: Configure Your Project

The `eas.json` file is already configured with:
- **Development**: For local development with Expo Go
- **Preview**: For internal testing (TestFlight) - **RECOMMENDED for testing**
- **Production**: For App Store submission or TestFlight (both work)

**Important**: Build numbers are auto-incremented to prevent duplicate version errors.

The Lambda Function URLs are configured in both preview and production builds.

## Understanding Build Profiles

### Preview Profile (Recommended for TestFlight Testing)
- **Purpose**: Internal testing via TestFlight
- **Distribution**: App Store (TestFlight)
- **Build Number**: Auto-incremented
- **Use Case**: Testing new features before production release

### Production Profile (For App Store or TestFlight)
- **Purpose**: App Store submission OR TestFlight
- **Distribution**: App Store
- **Build Number**: Auto-incremented
- **Use Case**: Final release to App Store or production TestFlight testing

**Key Point**: Both `preview` and `production` builds can be submitted to TestFlight. The difference is mainly in naming and organization.

## Step 3: Build for TestFlight (Preview Profile - Recommended)

For internal testing via TestFlight, use the **preview** profile:

```bash
eas build --platform ios --profile preview
```

This will:
- Build the iOS app with TestFlight configuration
- Auto-increment the build number (prevents duplicate version errors)
- Upload to EAS servers
- Provide a build ID for submission

**After the build completes**, submit to TestFlight:

```bash
eas submit --platform ios --profile preview
```

EAS will automatically select the most recent preview build.

## Step 4: Build for Production (App Store or TestFlight)

For App Store submission or production TestFlight testing:

```bash
eas build --platform ios --profile production
```

**After the build completes**, submit to TestFlight or App Store:

```bash
# For TestFlight
eas submit --platform ios --profile production

# Or for App Store (requires additional configuration)
eas submit --platform ios --profile production --latest
```

## Step 5: Fixing "Build Number Already Used" Error

If you see the error: **"The bundle version must be higher than the previously uploaded version"**

This means you're trying to upload a build with the same build number. The fix:

1. **Auto-increment is already configured** in `eas.json` - just build again:
   ```bash
   eas build --platform ios --profile preview
   ```
   EAS will automatically increment the build number.

2. **Or manually increment** in `app.json`:
   ```json
   {
     "expo": {
       "ios": {
         "buildNumber": "2"  // Increment from previous value
       }
     }
   }
   ```

## Step 6: Submit to TestFlight (After Build Completes)

After building, submit to TestFlight:

```bash
# For preview builds (recommended for testing)
eas submit --platform ios --profile preview

# Or for production builds
eas submit --platform ios --profile production
```

EAS will:
- Automatically select the most recent build for that profile
- Upload to App Store Connect
- Make it available in TestFlight

## Recommended Workflow

### For Testing (TestFlight)
1. **Build**: `eas build --platform ios --profile preview`
2. **Wait for build to complete** (check status at expo.dev)
3. **Submit**: `eas submit --platform ios --profile preview`
4. **Test in TestFlight** - users will receive the update

### For Production Release
1. **Build**: `eas build --platform ios --profile production`
2. **Wait for build to complete**
3. **Submit**: `eas submit --platform ios --profile production`
4. **Release to App Store** (or TestFlight for final testing)

## Environment Variables

The Lambda Function URLs are configured in `eas.json` for both preview and production builds:
- `EXPO_PUBLIC_API_URL`: https://kxttz3ig5h7pqelhipskxzgcli0tjpgm.lambda-url.eu-west-2.on.aws
- `EXPO_PUBLIC_LAMBDA_FUNCTION_URL`: Same as above
- `EXPO_PUBLIC_ML_API_URL`: https://g2wgmpepfskfs4ayfrbw4kln6i0brcdy.lambda-url.eu-west-2.on.aws
- `EXPO_PUBLIC_ML_LAMBDA_FUNCTION_URL`: Same as above

## iOS Configuration

The app is configured with:
- **Bundle Identifier**: `com.scalpel.mobile`
- **Version**: `1.0.0`
- **Build Number**: Auto-incremented (starts at 1, increments each build)
- **Permissions**: Camera and Location access
- **Scheme**: `scalpel://` (for deep linking)

## Troubleshooting

### Build Number Already Used Error
- **Cause**: Trying to upload a build with the same build number as a previous upload
- **Fix**: Build again - `autoIncrement: true` is configured, so EAS will automatically increment the build number
- **Or**: Manually increment `buildNumber` in `app.json`

### Build Fails
- Check that you're logged in: `eas whoami`
- Verify your Apple Developer account is linked
- Check build logs: `eas build:list`

### Missing Credentials
- Run `eas build:configure` to set up credentials
- Or manually configure in `eas.json`

### Environment Variables Not Working
- Verify they're set in the correct build profile in `eas.json`
- Check build logs to confirm variables are being injected

### Submission Fails
- Make sure the build completed successfully first
- Check that you're using the correct profile (`preview` or `production`)
- Verify App Store Connect credentials are configured

## Useful Commands

```bash
# Check login status
eas whoami

# List all builds
eas build:list

# View specific build details
eas build:view [BUILD_ID]

# Download build locally
eas build:download [BUILD_ID]

# Configure credentials
eas build:configure

# Check project status
eas project:info

# List submissions
eas submit:list
```

## Quick Reference

### TestFlight Testing (Recommended)
```bash
# 1. Build
eas build --platform ios --profile preview

# 2. Wait for completion, then submit
eas submit --platform ios --profile preview
```

### Production Release
```bash
# 1. Build
eas build --platform ios --profile production

# 2. Wait for completion, then submit
eas submit --platform ios --profile production
```

## Key Points

1. **Both preview and production builds can go to TestFlight** - use preview for testing, production for release
2. **Build numbers auto-increment** - no need to manually update
3. **Always wait for build to complete** before submitting
4. **EAS automatically selects the latest build** when you submit
5. **TestFlight is for testing** - App Store is for public release
