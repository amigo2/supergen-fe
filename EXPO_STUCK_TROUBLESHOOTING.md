# Expo Stuck - Troubleshooting Guide

## Quick Fix

If Expo is stuck and not loading:

1. **Kill the stuck processes:**
   ```bash
   kill 89108 829  # Replace with actual process IDs if different
   ```

2. **Clear cache and restart:**
   ```bash
   cd source-build-mobile/scalpel-mobile-app
   npx expo start --clear
   ```

   Or with npm:
   ```bash
   npm start -- --clear
   ```

## Common Causes

### 1. Metro Bundler Cache Issues
- **Solution**: Clear cache with `--clear` flag
- **Command**: `npx expo start --clear`

### 2. Backend Not Running
- **Check**: Verify backend containers are running
  ```bash
  docker ps | grep scalpel-api-local
  docker ps | grep scalpel-ml-local
  ```
- **Fix**: Start backend if not running
  ```bash
  cd source-build-mobile/scalpel-backend-mobile
  ./start_api_docker.sh api
  ./start_api_docker.sh ml
  ```

### 3. Network Connectivity Issues
- **Check**: Test backend connectivity
  ```bash
  curl http://localhost:5003/api/v2/health
  curl http://localhost:5004/api/v2/health
  ```
- **Fix**: If using physical device, set `EXPO_PUBLIC_LOCAL_IP` in `.env`:
  ```
  EXPO_PUBLIC_LOCAL_IP=192.168.1.131  # Your Mac's IP
  ```

### 4. Port Conflicts
- **Check**: Verify ports are available
  ```bash
  lsof -ti:8081  # Metro bundler port
  lsof -ti:19000  # Expo dev server port
  ```
- **Fix**: Kill processes using these ports or use different ports:
  ```bash
  npx expo start --port 8082
  ```

### 5. App Initialization Blocking
- **Check**: Look for blocking operations in:
  - `app/index.tsx` - Initial auth check
  - `app/_layout.tsx` - API client initialization
  - `src/services/authService.ts` - Token retrieval
- **Fix**: Check console logs for errors or timeouts

## Debug Steps

1. **Check Expo logs:**
   ```bash
   # In the terminal where Expo is running
   # Look for error messages or warnings
   ```

2. **Check device/simulator logs:**
   - **iOS Simulator**: Open Console.app
   - **Android Emulator**: `adb logcat`
   - **Physical Device**: Check Expo Go app logs

3. **Check backend logs:**
   ```bash
   docker logs scalpel-api-local --tail 50
   docker logs scalpel-ml-local --tail 50
   ```

4. **Check network requests:**
   - Open React Native Debugger
   - Check Network tab for failed requests
   - Verify API URLs are correct

## Reset Everything

If nothing works, do a full reset:

```bash
# 1. Kill all Expo/Node processes
pkill -f expo
pkill -f node

# 2. Clear all caches
cd source-build-mobile/scalpel-mobile-app
rm -rf node_modules/.cache
rm -rf .expo
npx expo start --clear

# 3. If still stuck, reinstall dependencies
rm -rf node_modules
npm install
npx expo start --clear
```

## Check App Entry Point

The app starts in `app/index.tsx` which:
1. Checks for stored authentication tokens
2. Redirects to `/spot-check/tray-selection` if authenticated
3. Redirects to `/client-selection` if not authenticated

If stuck on loading screen, check:
- Is `authService.getStoredTokens()` hanging?
- Are there network requests blocking?
- Check console for errors in `app/index.tsx`

## Still Stuck?

1. Check if backend is accessible:
   ```bash
   curl http://localhost:5003/api/v2/health
   ```

2. Verify environment variables:
   ```bash
   cat .env
   ```

3. Try starting Expo in a new terminal window

4. Check for TypeScript/compilation errors:
   ```bash
   npx tsc --noEmit
   ```

