# Fix TurboModuleRegistry Error

## Error
```
TurboModuleRegistry.get is not a function (it is undefined)
```

This is a React Native/Expo infrastructure issue, not related to our code.

## Solutions (try in order)

### Solution 1: Clear Metro Bundler Cache
```bash
cd source-build-mobile/scalpel-mobile-app
npx expo start --clear
```

### Solution 2: Clean Install
```bash
cd source-build-mobile/scalpel-mobile-app
rm -rf node_modules
rm -rf .expo
npm install
npx expo start --clear
```

### Solution 3: Reset Watchman (if on Mac)
```bash
watchman watch-del-all
cd source-build-mobile/scalpel-mobile-app
npx expo start --clear
```

### Solution 4: Rebuild Native Modules (if on physical device)
```bash
cd source-build-mobile/scalpel-mobile-app
# For iOS
npx expo prebuild --clean
npx expo run:ios

# For Android
npx expo prebuild --clean
npx expo run:android
```

### Solution 5: Check Expo SDK Compatibility
The error might be due to React Native 0.81.5 with Expo SDK 54. Try:
```bash
npx expo install --fix
```

## Most Common Fix
Usually Solution 1 (clearing cache) fixes it:
```bash
npx expo start --clear
```

