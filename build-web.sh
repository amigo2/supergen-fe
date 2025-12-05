#!/bin/bash
# Build script for Expo web deployment

set -e

# Colors for output
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${GREEN}🔵 Building Expo web app...${NC}"

# Navigate to app directory
cd "$(dirname "$0")"

# Check if node_modules exists
if [ ! -d "node_modules" ]; then
  echo -e "${YELLOW}📦 Installing dependencies...${NC}"
  npm install
fi

# Check for Lambda Function URL
if [ -z "$EXPO_PUBLIC_API_URL" ] && [ -z "$EXPO_PUBLIC_LAMBDA_FUNCTION_URL" ]; then
  echo -e "${YELLOW}⚠️  Warning: EXPO_PUBLIC_API_URL or EXPO_PUBLIC_LAMBDA_FUNCTION_URL not set${NC}"
  echo "The app will use default API URL. Set environment variable for production:"
  echo "  export EXPO_PUBLIC_API_URL=https://your-lambda-function-url.lambda-url.eu-west-2.on.aws"
fi

# Build for web
echo -e "${GREEN}🏗️  Building web bundle...${NC}"
npx expo export --platform web

# The output will be in the 'dist' directory
echo -e "${GREEN}✅ Build complete! Output in 'dist' directory${NC}"
echo "📁 Ready to deploy to S3"

