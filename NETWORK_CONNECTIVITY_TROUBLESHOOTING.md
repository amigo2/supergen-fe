# Network Connectivity Troubleshooting

## Problem: "Network request failed" when connecting to backend

The mobile app is trying to connect to your Mac's IP address (`192.168.1.131`) but the connection is failing.

## Quick Diagnosis Steps

### 1. Check if Backend Services are Running

```bash
# Check if Docker containers are running
cd source-build-mobile/scalpel-backend-mobile
docker ps | grep scalpel

# You should see:
# - scalpel-api-local (port 5003)
# - scalpel-ml-local (port 5004)
```

If containers aren't running, start them:
```bash
docker-compose -f docker-compose.local.yml up -d
```

### 2. Verify Your Mac's IP Address

The IP `192.168.1.131` might be incorrect. Check your actual IP:

```bash
# On Mac, find your IP address
ifconfig | grep "inet " | grep -v 127.0.0.1

# Or use:
ipconfig getifaddr en0  # For Wi-Fi
ipconfig getifaddr en1  # For Ethernet
```

### 3. Test Backend Connectivity from Mac

```bash
# Test API service (port 5003)
curl http://localhost:5003/api/v2/health

# Test ML service (port 5004)
curl http://localhost:5004/api/v2/health
```

If these fail, the services aren't running properly.

### 4. Test from Your Device's Network

From your physical device (iPhone/iPad), try accessing:
- `http://192.168.1.131:5003/api/v2/health`
- `http://192.168.1.131:5004/api/v2/health`

**Important**: Make sure your Mac and device are on the **same Wi-Fi network**.

### 5. Check Mac Firewall Settings

1. Open **System Settings** → **Network** → **Firewall**
2. Make sure firewall allows incoming connections for Docker/containers
3. Or temporarily disable firewall to test

### 6. Verify Docker Port Mapping

Check that ports are properly exposed:

```bash
# Check if ports are listening
lsof -i :5003
lsof -i :5004

# Should show Docker processes
```

### 7. Update IP Address in App

If your Mac's IP changed, update the environment variable:

```bash
# In your .env file or when starting Expo:
export EXPO_PUBLIC_LOCAL_IP=YOUR_ACTUAL_IP

# Then restart Expo:
npx expo start --clear
```

## Common Solutions

### Solution 1: Use localhost (for Simulator/Emulator)

If using iOS Simulator or Android Emulator, you can use `localhost`:

```bash
# Remove or unset EXPO_PUBLIC_LOCAL_IP
unset EXPO_PUBLIC_LOCAL_IP

# Restart Expo
npx expo start --clear
```

### Solution 2: Restart Docker Services

```bash
cd source-build-mobile/scalpel-backend-mobile
docker-compose -f docker-compose.local.yml down
docker-compose -f docker-compose.local.yml up -d
```

### Solution 3: Check Docker Network

```bash
# Check if containers are on the right network
docker network ls
docker inspect scalpel-api-local | grep NetworkMode
docker inspect scalpel-ml-local | grep NetworkMode
```

### Solution 4: Use ngrok or Similar (Alternative)

If direct IP connection doesn't work, use a tunnel:

```bash
# Install ngrok
brew install ngrok

# Expose API service
ngrok http 5003

# Expose ML service (in another terminal)
ngrok http 5004

# Use the ngrok URLs in your app config
```

## Verification Checklist

- [ ] Docker containers are running (`docker ps`)
- [ ] Services respond on localhost (`curl http://localhost:5003/api/v2/health`)
- [ ] Mac and device are on same Wi-Fi network
- [ ] Mac firewall allows Docker connections
- [ ] IP address is correct (`ifconfig` or `ipconfig getifaddr en0`)
- [ ] `EXPO_PUBLIC_LOCAL_IP` is set correctly
- [ ] Expo app was restarted after changing IP

## Still Not Working?

1. **Check Docker logs**:
   ```bash
   docker logs scalpel-api-local
   docker logs scalpel-ml-local
   ```

2. **Try accessing from browser on your device**:
   - Open Safari/Chrome on your iPhone
   - Navigate to: `http://192.168.1.131:5003/api/v2/health`
   - If this works, the issue is with the app, not network

3. **Check Expo logs** for more details about the network error

4. **Try using the Lambda URLs** (cloud backend) instead:
   - Set `EXPO_PUBLIC_API_URL` to Lambda Function URL
   - Set `EXPO_PUBLIC_ML_API_URL` to ML Lambda Function URL
   - This bypasses local network issues

