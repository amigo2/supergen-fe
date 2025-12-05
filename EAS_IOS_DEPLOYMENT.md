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
- **Preview**: For internal testing (TestFlight)
- **Production**: For App Store submission

The Lambda Function URL is already configured in the build profiles.

## Step 3: Build for iOS Preview (TestFlight)

For internal testing via TestFlight:

```bash
eas build --platform ios --profile preview
```

This will:
- Build the iOS app
- Upload to EAS servers
- Provide a link to download/install via TestFlight

## Step 4: Build for Production (App Store)

For App Store submission:

```bash
eas build --platform ios --profile production
```

## Step 5: Submit to App Store (Optional)

After building, you can submit directly to the App Store:

```bash
eas submit --platform ios --profile production
```

**Note**: You'll need to update the `submit` section in `eas.json` with your Apple ID and App Store Connect details.

## Step 6: Update App Store Connect Details

Edit `eas.json` and update the `submit.production.ios` section:

```json
"submit": {
  "production": {
    "ios": {
      "appleId": "your-apple-id@example.com",
      "ascAppId": "your-app-store-connect-app-id",
      "appleTeamId": "your-apple-team-id"
    }
  }
}
```

## Environment Variables

The Lambda Function URL is configured in `eas.json` for both preview and production builds:
- `EXPO_PUBLIC_API_URL`: https://kxttz3ig5h7pqelhipskxzgcli0tjpgm.lambda-url.eu-west-2.on.aws
- `EXPO_PUBLIC_LAMBDA_FUNCTION_URL`: Same as above

## iOS Configuration

The app is configured with:
- **Bundle Identifier**: `com.scalpel.mobile`
- **Version**: `1.0.0`
- **Permissions**: Camera and Location access
- **Scheme**: `scalpel://` (for deep linking)

## Troubleshooting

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

## Useful Commands

```bash
# Check login status
eas whoami

# List builds
eas build:list

# View build details
eas build:view [BUILD_ID]

# Download build
eas build:download [BUILD_ID]

# Configure credentials
eas build:configure

# Check project status
eas project:info
```

## Next Steps

1. Run `eas login` to authenticate
2. Run `eas build --platform ios --profile preview` for TestFlight
3. Once approved, run `eas build --platform ios --profile production` for App Store

