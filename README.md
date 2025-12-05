# Scalpel Mobile App

Expo (React Native) mobile application for Scalpel tray validation and data capture workflows.

## 🚀 Live Deployments

**Web Application**: [https://d920m3lizf3s2.cloudfront.net](https://d920m3lizf3s2.cloudfront.net)

**iOS App**: Available via TestFlight (internal testing)

**Backend API**: [https://kxttz3ig5h7pqelhipskxzgcli0tjpgm.lambda-url.eu-west-2.on.aws/](https://kxttz3ig5h7pqelhipskxzgcli0tjpgm.lambda-url.eu-west-2.on.aws/)

## Overview

This is the mobile frontend application for the Scalpel system, built with Expo (React Native) and TypeScript. It supports iOS, Android, and Web platforms. The app is fully deployed and integrated with the backend API.

## Technology Stack

- **Framework**: Expo (React Native) ~54.0.25
- **Language**: TypeScript
- **State Management**: Redux Toolkit
- **Navigation**: Expo Router (file-based routing)
- **Styling**: NativeWind (Tailwind CSS for React Native)
- **Platforms**: iOS, Android, Web

## Project Structure

```
scalpel-mobile-app/
├── app/                    # Expo Router (file-based routing)
│   ├── _layout.tsx        # Root layout
│   └── index.tsx          # Home screen
├── src/
│   ├── components/        # Reusable UI components
│   ├── screens/          # Screen components
│   ├── stores/           # Redux Toolkit slices
│   │   └── store.ts      # Redux store configuration
│   ├── services/         # API client and business logic
│   ├── hooks/            # Custom React hooks
│   ├── utils/            # Utility functions
│   └── types/            # TypeScript type definitions
├── assets/               # Images, fonts, static assets
├── app.json              # Expo configuration
├── metro.config.js       # Metro bundler config (NativeWind)
├── tailwind.config.js    # Tailwind CSS configuration
├── global.css            # Tailwind CSS imports
├── package.json
└── tsconfig.json
```

## Installed Dependencies

### Core
- `expo` - Core Expo SDK
- `expo-router` - File-based routing
- `react-native` - React Native core
- `react-native-web` & `react-dom` - Web support

### State Management
- `@reduxjs/toolkit` - Redux Toolkit
- `react-redux` - React bindings for Redux

### Authentication
- `expo-auth-session` - OAuth/OIDC authentication (Cognito SSO)
- `expo-secure-store` - Secure token storage (keychain/key store)

### Camera & Images
- `expo-camera` - Camera access
- `expo-image-picker` - Image picker (camera/gallery)
- `expo-image-manipulator` - Image compression and resizing
- `expo-file-system` - File system access for base64 encoding

### Location & Network
- `expo-location` - GPS location services
- `@react-native-community/netinfo` - Network state detection

### Storage & Offline
- `@react-native-async-storage/async-storage` - Offline data storage

### UI & Styling
- `nativewind` - Tailwind CSS for React Native
- `tailwindcss` - Tailwind CSS core
- `react-native-safe-area-context` - Safe area handling
- `react-native-gesture-handler` - Gesture handling

## Configuration

### App Configuration (`app.json`)
- **Package Name**: `com.scalpel.mobile` (iOS & Android)
- **Permissions**: CAMERA, ACCESS_FINE_LOCATION
- **Plugins**: expo-camera, expo-location, expo-router
- **Web Support**: Enabled with Metro bundler

### TypeScript
- Strict mode enabled
- Path aliases configured (`@/*` for `src/*`)

## Getting Started

### Prerequisites
- Node.js 18+
- npm or yarn
- Expo CLI (comes with project)
- iOS Simulator (for iOS development) or Android Emulator (for Android development)

### Development

```bash
# Start Expo development server
npm start

# Run on iOS simulator
npm run ios

# Run on Android emulator
npm run android

# Run on web
npm run web
```

## Current Development Status

**Phase 0** - ✅ **Completed & Deployed**

### ✅ Phase 0: Authentication & Basic Setup - COMPLETED
- [x] Project structure setup (clean, organized)
- [x] TypeScript configuration
- [x] State management setup (Redux Toolkit)
- [x] Navigation setup (Expo Router)
- [x] Basic UI shell with gradient styling
- [x] SSO Authentication (Multi-Tenant: Mayo & GMLX)
- [x] API Client Setup
- [x] Cognito integration with Hosted UI
- [x] Token management and secure storage
- [x] Client selection screen
- [x] Tray listing and search
- [x] Web deployment to S3/CloudFront
- [x] iOS deployment via EAS/TestFlight

### 🚧 Phase 1: Spot Check Workflow - In Progress
- [x] Camera Integration (Network-adaptive resolution)
- [x] Tray Selection UI
- [ ] Validation Workflow UI (partial)
- [ ] Results Submission
- [ ] Network & Offline Handling

### Deployment Status
- ✅ **Web**: Deployed to S3/CloudFront at `https://d920m3lizf3s2.cloudfront.net`
- ✅ **iOS**: Deployed to TestFlight via EAS
- ✅ **Backend Integration**: Connected to Lambda Function URL
- ✅ **Authentication**: Working with Mayo Cognito User Pool

## Documentation

- **[DEPLOYMENT.md](./DEPLOYMENT.md)** - Web deployment guide (S3/CloudFront)
- **[EAS_IOS_DEPLOYMENT.md](./EAS_IOS_DEPLOYMENT.md)** - iOS deployment guide (EAS/TestFlight)
- **[COGNITO_AUTHENTICATION_ARCHITECTURE.md](../DOCUMENTATION/COGNITO_AUTHENTICATION_ARCHITECTURE.md)** - Complete guide to Cognito authentication flow (Frontend & Backend)
- **[MOBILE_EXECUTION_PLAN.md](../DOCUMENTATION/MOBILE_EXECUTION_PLAN.md)** - Detailed development phases and requirements

## Backend Integration

The mobile app integrates with the `scalpel-backend-mobile` API service deployed on AWS Lambda.

**Backend API**: [https://kxttz3ig5h7pqelhipskxzgcli0tjpgm.lambda-url.eu-west-2.on.aws/](https://kxttz3ig5h7pqelhipskxzgcli0tjpgm.lambda-url.eu-west-2.on.aws/)

**API Documentation**: 
- [Swagger UI](https://kxttz3ig5h7pqelhipskxzgcli0tjpgm.lambda-url.eu-west-2.on.aws/docs)
- [ReDoc](https://kxttz3ig5h7pqelhipskxzgcli0tjpgm.lambda-url.eu-west-2.on.aws/redoc)

See [scalpel-backend-mobile/README.md](../scalpel-backend-mobile/README.md) for complete backend documentation.

### Environment Configuration

The app automatically connects to:
- **Development**: Local backend at `http://localhost:5003` (when running locally)
- **Production**: Lambda Function URL (configured via environment variables)

Environment variables are set during build:
- `EXPO_PUBLIC_API_URL` - Backend API URL
- `EXPO_PUBLIC_LAMBDA_FUNCTION_URL` - Lambda Function URL (production)
- `EXPO_PUBLIC_MAYO_USER_POOL_ID` - Mayo Cognito User Pool ID
- `EXPO_PUBLIC_MAYO_CLIENT_ID` - Mayo Cognito App Client ID

## Key Features (Planned)

- **Multi-Tenant Authentication**: Support for Mayo and GMLX Cognito User Pools
- **Spot Check Workflow**: Camera capture, tray validation, and results submission
- **Data Capture Workflow**: Training data collection (Phase 2)
- **Offline Support**: Queue operations when offline, sync when online
- **Network-Adaptive**: Adjusts image resolution based on network speed (4G/5G/WiFi)
- **High-Resolution Images**: Captures at 4032x3024 (12MP) or higher for ML inference

## Development Notes

- **Image Resolution**: Target 4032x3024 (12MP), never resize below 3024x2268 (7MP)
- **Image Compression**: JPEG quality 85-90% to preserve ML inference detail
- **Network Detection**: Uses `@react-native-community/netinfo` for network speed detection
- **Offline Queue**: Uses `@react-native-async-storage/async-storage` for offline storage
- **Token Storage**: Uses `expo-secure-store` for secure token persistence (30-day refresh tokens)

## Deployment

### Web Deployment

The web version is deployed to AWS S3 and CloudFront:

```bash
# Build web version
./build-web.sh

# Deploy to S3/CloudFront
./deploy-web.sh
```

**Deployed URL**: [https://d920m3lizf3s2.cloudfront.net](https://d920m3lizf3s2.cloudfront.net)

See [DEPLOYMENT.md](./DEPLOYMENT.md) for detailed deployment instructions.

### iOS Deployment

The iOS app is deployed via EAS (Expo Application Services) to TestFlight:

```bash
# Build for TestFlight
eas build --platform ios --profile preview

# Submit to App Store (after build)
eas submit --platform ios --latest
```

See [EAS_IOS_DEPLOYMENT.md](./EAS_IOS_DEPLOYMENT.md) for detailed iOS deployment instructions.

## Notes

- Project uses `--legacy-peer-deps` for npm installs due to React 19 compatibility
- NativeWind v4 is configured with Metro bundler
- Expo Router uses file-based routing in the `app/` directory
- App name: **ScalpelAI** (configured in `app.json`)
- Logo: Uses `ScalpelAI_logo.png` for app icon and splash screen

