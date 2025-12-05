# EAS iOS Build Setup Instructions

## Issue: Reusing Credentials from Another App

EAS is trying to reuse credentials from `tickleticket-frontend-expo`, but ScalpelAI is a new app with bundle ID `com.scalpel.mobile`.

## Solution Options

### Option 1: Use TestFlight Distribution (Recommended - No Device Registration Needed)

The `preview` profile has been updated to use `"distribution": "store"` which allows TestFlight distribution. This doesn't require manual device registration.

**To build:**
```bash
cd scalpel-mobile-app
eas build --platform ios --profile preview
```

When prompted:
- **Reuse distribution certificate?** → Choose **"No"** to create new credentials for ScalpelAI
- **Encryption compliance?** → Answer **"yes"** (app uses standard HTTPS encryption)

### Option 2: Set Up New Credentials Manually

If you want to use internal distribution, you need to:

1. **Set up credentials for this app:**
   ```bash
   eas credentials --platform ios --profile preview
   ```
   - Choose **"Set up new credentials"** or **"No"** when asked to reuse
   - Select your Apple Developer team
   - EAS will create new certificates and provisioning profiles for `com.scalpel.mobile`

2. **Register devices (for internal distribution):**
   ```bash
   eas device:create
   ```
   - Follow prompts to add your iOS device UDID
   - Or add devices via Apple Developer Portal

3. **Then build:**
   ```bash
   eas build --platform ios --profile preview
   ```

## Current Configuration

- **App Name**: ScalpelAI
- **Bundle ID**: com.scalpel.mobile
- **Distribution**: Store (TestFlight) for preview profile
- **Encryption**: Non-exempt (ITSAppUsesNonExemptEncryption: false)

## Notes

- TestFlight distribution is easier and doesn't require device registration
- Internal distribution requires registering each device UDID
- The build will create new credentials automatically if you choose not to reuse

