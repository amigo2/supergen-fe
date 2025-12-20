# Local vs Cloud Inference Strategy

## Overview

This document explains the strategy for handling image processing and inference for local development vs cloud deployment.

## Current Implementation

### Image Processing Modes

The app automatically detects whether it's running against local or cloud inference endpoints and adjusts image processing accordingly:

#### Local Inference Mode
- **Detection**: Automatically detected when ML API URL contains `localhost`, `127.0.0.1`, or is in `__DEV__` mode without Lambda URLs
- **Image Quality**: **Full quality** (100%)
- **Image Resolution**: **No resizing** - uses original captured resolution
- **Compression**: **None** - original image sent as-is
- **Purpose**: Maximum quality for accurate ML inference during development/testing

#### Cloud Inference Mode
- **Detection**: When ML API URL points to Lambda Function URL (cloud)
- **Image Quality**: 85-90% JPEG quality
- **Image Resolution**: 
  - Minimum: 3024x2268 (7MP) - required for ML models
  - Maximum: 5472x3648 (20MP) for WiFi/5G, 4032x3024 (12MP) for 4G
- **Compression**: Applied to optimize upload size
- **Purpose**: Balance between quality and upload size for cloud inference

## Configuration

### Detection Logic

Located in `src/utils/config.ts`:

```typescript
isLocalInference: () => {
  const mlUrl = getMlApiUrl();
  return mlUrl.includes('localhost') || 
         mlUrl.includes('127.0.0.1') || 
         (__DEV__ && !mlUrl.includes('lambda-url'));
}
```

### Image Processing

Located in `src/utils/imageUtils.ts`:

- `processCapturedImage()` - Automatically uses full quality for local, optimized for cloud
- `TestValidationCard` - Same automatic detection for test images

## Usage

### Local Development

1. **Start local ML service** (port 5004):
   ```bash
   cd source-build-mobile/scalpel-backend-mobile
   docker-compose -f docker-compose.local.yml up ml
   ```

2. **Run mobile app** - It will automatically detect local mode and use full quality

3. **For physical device testing** - Set `EXPO_PUBLIC_LOCAL_IP` to your Mac's IP:
   ```bash
   export EXPO_PUBLIC_LOCAL_IP=192.168.1.131
   ```

### Cloud Deployment

1. **Set environment variables** in `eas.json` or build configuration:
   ```json
   {
     "EXPO_PUBLIC_ML_API_URL": "https://your-lambda-url.lambda-url.eu-west-2.on.aws"
   }
   ```

2. **Build and deploy** - App will automatically use cloud-optimized processing

## Image Processing Details

### Local Mode Processing

```typescript
// No compression, no resizing
quality: 1.0 (100%)
maxWidth: 99999 (no limit)
maxHeight: 99999 (no limit)
```

**Result**: Original image at full resolution and quality sent to local ML service.

### Cloud Mode Processing

```typescript
// Optimized for upload
quality: 0.85-0.90 (85-90%)
maxWidth: 4032-5472 (network-adaptive)
maxHeight: 3024-3648 (network-adaptive)
minWidth: 3024 (required for ML)
minHeight: 2268 (required for ML)
```

**Result**: Compressed and resized image optimized for cloud upload while maintaining ML accuracy.

## Benefits

1. **Local Development**: Full quality ensures accurate testing and debugging
2. **Cloud Deployment**: Optimized upload size reduces bandwidth and improves performance
3. **Automatic Detection**: No manual configuration needed - app detects environment automatically
4. **Future-Proof**: Easy to adjust cloud strategy without affecting local development

## Future Cloud Inference Strategy

Once local inference is working correctly, we can decide on cloud inference strategy:

### Options to Consider:

1. **Direct Lambda Upload**: Current approach - compress and upload to Lambda
2. **S3 Pre-upload**: Upload to S3 first, then reference in Lambda (for very large images)
3. **Progressive Upload**: Upload at lower quality first, then enhance if needed
4. **Chunked Upload**: Split large images into chunks for Lambda processing

### Decision Factors:

- Image size limits (API Gateway: 10MB, Lambda: varies)
- Upload speed vs processing time
- Cost considerations (Lambda execution time, bandwidth)
- User experience (upload progress, error handling)

## Notes

- Local inference uses original image dimensions - no upscaling/downscaling
- Cloud inference maintains minimum 3024x2268 resolution for ML accuracy
- Quality settings are automatically adjusted based on detection
- Both camera capture and test image selection use the same logic

---

## How ML Inference Works

### Image Processing Pipeline

The ML inference process does **not** read pixels one-by-one. Instead, it uses a sophisticated computer vision pipeline:

#### 1. **Image Decoding & Format Conversion**
- Base64 image is decoded into a NumPy array (BGR format, uint8)
- Image dimensions are preserved (e.g., 5472x3648x3 for RGB)
- Format: `numpy.ndarray` with shape `(height, width, channels)`

#### 2. **Homography Alignment**
- Uses **ORB (Oriented FAST and Rotated BRIEF)** feature detection
- Matches features between the captured image and template image
- Computes a **homography matrix** (3x3 transformation matrix) using RANSAC
- Aligns the captured image to match the template's perspective/angle
- **Purpose**: Ensures slots are in the correct positions regardless of camera angle

#### 3. **Feature Extraction** (Not Pixel-by-Pixel)
- For each slot polygon, extracts **classical computer vision features**:
  - **Color features**: Pixel similarity comparisons (RGB/BGR values)
  - **Edge features**: Canny edge detection, edge similarity
  - **Spatial features**: Histogram of gradients, texture analysis
- Features are extracted from the **aligned image region** within each slot polygon
- **Not raw pixels**: Features are statistical/geometric representations

#### 4. **Model Prediction**
- Uses `ThresholdedSimilarity` model (not deep learning, classical ML)
- Compares extracted features against:
  - **Base template** (expected instrument)
  - **Empty template** (empty slot)
- Calculates similarity scores:
  - `query_base_pixel_sim`: Similarity to expected instrument
  - `query_empty_pixel_sim`: Similarity to empty slot
  - `query_base_edge_sim`: Edge similarity to expected instrument
  - `query_empty_edge_sim`: Edge similarity to empty slot
- **Prediction logic**:
  - If similarity to base > threshold → **"full"** (instrument detected)
  - If similarity to empty > threshold → **"empty"** (no instrument)
  - Otherwise → **"wrong"** or **"misfit"** (incorrect instrument or poor alignment)

#### 5. **Polygon Normalization**
- Converts slot polygon coordinates to normalized [0, 1] range
- Coordinates are relative to the full image dimensions
- Used for frontend rendering overlay

### Why High Resolution Matters

- **Feature Detection**: Higher resolution = more ORB keypoints = better homography alignment
- **Edge Detection**: More pixels = finer edge details = better edge similarity matching
- **Color Accuracy**: Higher bit depth preserves color information for pixel similarity
- **Alignment Quality**: Better alignment = more accurate slot region extraction

### Minimum Resolution: 3024x2268 (7MP)

**Source of This Requirement**:
- **Kiosk System Standard**: The kiosk system uses **5472x3648 (20MP)** as the standard resolution
- **Documentation References**: Multiple planning documents specify 3024x2268 (7MP) as the minimum "acceptable for slow networks"
- **Code References**: Listed as a "common format" in `processing_utils.py` alongside 4032x3024 (12MP) and 5472x3648 (20MP)
- **Computer Vision Best Practices**: ORB feature detection and homography alignment benefit from higher resolution

**Important Notes**:
- ⚠️ **This is a recommendation, not a hardcoded requirement** - the ML model code does not enforce a minimum resolution
- ⚠️ **Not empirically validated** - The 7MP minimum appears to be based on:
  1. Kiosk system using 20MP (5472x3648)
  2. Network bandwidth considerations (7MP is ~50% of 12MP, making it "acceptable for slow networks")
  3. Computer vision best practices for feature detection
- ⚠️ **Actual minimum needs testing** - Lower resolutions may work but with reduced accuracy:
  - Below 7MP: Fewer ORB keypoints → poorer homography alignment → less accurate slot detection
  - Below 5MP: Significant degradation in feature extraction quality
  - Below 3MP: Likely unreliable for accurate inference

**Recommendation**: 
- **For local inference**: Use full quality (original resolution, typically 5472x3648 or higher)
- **For cloud inference**: Test with various resolutions to determine actual minimum:
  - Start with 3024x2268 (7MP) as baseline
  - Test lower resolutions (e.g., 2400x1800, 2000x1500) to find breaking point
  - Measure accuracy degradation vs. upload time tradeoff

---

## Cloud Inference Alternatives

### Current Approach: Direct Lambda Upload

**Limitations**:
- API Gateway payload limit: **10MB** (hard limit)
- Lambda execution time: 30s-15min (depending on configuration)
- Base64 encoding overhead: ~33% size increase
- Network upload time: Can be slow on mobile networks

**Current Implementation**:
- Compress images to 85-90% JPEG quality
- Resize to 4032x3024 (12MP) or 5472x3648 (20MP) based on network
- Send directly to Lambda via HTTP POST

### Alternative 1: S3 Pre-Upload (Recommended for Full Quality)

**Architecture**:
```
Mobile App → S3 (full quality) → Lambda (reads from S3) → Results
```

**Benefits**:
- ✅ **No size limits**: S3 can handle images up to 5TB
- ✅ **Full quality**: Upload original 5472x3648 (20MP) at 100% quality
- ✅ **Faster uploads**: S3 multipart upload is optimized for large files
- ✅ **Cost-effective**: S3 storage is cheap, Lambda reads directly from S3
- ✅ **Resumable**: Can resume interrupted uploads
- ✅ **Progress tracking**: Real-time upload progress feedback

**Implementation Steps**:
1. **Mobile App**:
   - Upload image to S3 using AWS SDK (with presigned URL or Cognito credentials)
   - Get S3 object key/URL
   - Send S3 URL to Lambda (instead of base64 image)

2. **Lambda Function**:
   - Receive S3 URL in request
   - Download image from S3 using `boto3`
   - Process image at full quality
   - Return results

3. **S3 Configuration**:
   - Create S3 bucket (e.g., `scalpel-validation-images`)
   - Set lifecycle policy (delete after 24 hours)
   - Configure CORS for mobile app
   - Use presigned URLs or IAM roles for access

**Code Example**:
```python
# Lambda handler
import boto3
s3 = boto3.client('s3')

def lambda_handler(event, context):
    s3_url = event['image_s3_url']
    bucket, key = parse_s3_url(s3_url)
    
    # Download from S3
    response = s3.get_object(Bucket=bucket, Key=key)
    image_bytes = response['Body'].read()
    
    # Decode image
    import cv2
    import numpy as np
    nparr = np.frombuffer(image_bytes, np.uint8)
    image = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
    
    # Process at full quality
    results = run_validation(image, ...)
    return results
```

### Alternative 2: S3 + SQS (Async Processing)

**Architecture**:
```
Mobile App → S3 → SQS → Lambda (async) → Results via WebSocket/Polling
```

**Benefits**:
- ✅ Handles very large images (>50MB)
- ✅ Non-blocking: User doesn't wait for processing
- ✅ Scalable: Multiple Lambda instances process queue
- ✅ Retry logic: Failed jobs can be retried

**Use Case**: When processing time > 30 seconds or images > 20MB

### Alternative 3: Hybrid Approach (Smart Routing)

**Strategy**:
- **Small images** (<5MB): Direct Lambda upload (fast, simple)
- **Large images** (>5MB): S3 upload → Lambda reads from S3
- **Very large** (>20MB): S3 → SQS → Async processing

**Implementation**:
```typescript
// Mobile app logic
if (imageSize < 5MB) {
  // Direct upload to Lambda
  await mlApiClient.post('/validations/runs/compat-mobile', { image_data: base64 });
} else {
  // Upload to S3 first
  const s3Url = await uploadToS3(image);
  await mlApiClient.post('/validations/runs/compat-mobile-s3', { image_s3_url: s3Url });
}
```

### Alternative 4: Progressive Quality Upload

**Strategy**:
1. Upload low-quality preview (fast)
2. Show preliminary results
3. Upload full quality in background
4. Refine results when full quality arrives

**Benefits**:
- ✅ Fast initial feedback
- ✅ Full quality for accuracy
- ✅ Better UX (perceived performance)

### Cost Comparison

| Approach | Upload Time | Quality | Cost/Month (1000 images) |
|----------|-------------|---------|--------------------------|
| Direct Lambda | 2-5s | 85-90% | ~$0.50 (Lambda only) |
| S3 Pre-Upload | 3-8s | 100% | ~$0.60 (S3 + Lambda) |
| S3 + SQS Async | 3-8s | 100% | ~$0.70 (S3 + SQS + Lambda) |

**Note**: Costs are approximate and depend on image size, Lambda configuration, and S3 storage duration.

### Recommended Strategy

**For Local Development**: ✅ **Full quality, no compression** (current implementation)

**For Cloud Production**: 
1. **Phase 1**: Implement S3 pre-upload for images >5MB
2. **Phase 2**: Add hybrid routing (direct for small, S3 for large)
3. **Phase 3**: Add async processing for very large images if needed

**Why S3?**
- No size limits (can send full 20MP at 100% quality)
- Better upload performance (multipart upload)
- Cost-effective for temporary storage
- Standard AWS pattern (well-documented, reliable)

---

## Implementation Status

### ✅ Completed
- Local inference: Full quality (100%), no compression
- Automatic detection of local vs cloud
- Image processing utilities

### 🚧 TODO (Cloud Inference)
- [ ] Implement S3 upload in mobile app
- [ ] Create Lambda endpoint that accepts S3 URLs
- [ ] Configure S3 bucket with lifecycle policy
- [ ] Add upload progress UI
- [ ] Implement hybrid routing (direct vs S3)
- [ ] Add error handling for S3 upload failures

