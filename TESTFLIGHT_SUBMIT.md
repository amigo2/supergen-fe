# Submitting to TestFlight

Your build is complete! To submit it to TestFlight, run this command **interactively**:

```bash
cd scalpel-mobile-app
eas submit --platform ios --latest
```

## What will happen:

1. **EAS will prompt you to log in to Apple Developer** - Enter your Apple ID credentials
2. **EAS will check if the app exists in App Store Connect:**
   - If the app doesn't exist, EAS will create it automatically
   - If it exists, EAS will use the existing app
3. **EAS will upload the build to TestFlight**

## Alternative: Submit specific build

If you want to submit a specific build:

```bash
eas submit --platform ios --id 5f3a9f6d-7a1e-448f-917a-1b086070573c
```

## After submission:

1. Go to [App Store Connect](https://appstoreconnect.apple.com)
2. Navigate to your app (ScalpelAI)
3. Go to TestFlight tab
4. The build will appear there (may take a few minutes to process)
5. Add internal testers or external testers
6. Testers will receive an email invitation

## Notes:

- First time: EAS will create the app in App Store Connect automatically
- Bundle ID: `com.scalpel.mobile`
- App Name: ScalpelAI
- The build is already finished and ready to submit

