import { apiClient, mlApiClient } from './apiClient';

export interface ValidationRunRequest {
  tray_type: string;
  instance?: string;
  level: string;
  image_data: string; // base64 encoded image
  model_id?: string; // optional
  hardware_type?: 'b1' | 'ipad' | 'mobile'; // optional
  feature_flags?: { [key: string]: boolean }; // optional
}

export interface ValidationRunResponse {
  validation_results: {
    detected_instruments?: Array<{
      uuid: string;
      name?: string;
      confidence?: number;
      polygon?: Array<[number, number]>;
      normalised_polygon?: Array<[number, number]>;
      slot_id?: string;
      slot_index?: number;
      setting?: {
        empty?: boolean;
        fitted?: boolean;
      };
    }>;
    missing_instruments?: Array<{
      uuid: string;
      name?: string;
      expected_slot?: string;
      normalised_polygon?: Array<[number, number]>;
    }>;
    polygons?: Array<{
      slot_id: string;
      polygon: Array<[number, number]>;
      status: 'detected' | 'missing' | 'empty';
    }>;
    alignment?: {
      success: boolean;
      transform?: any;
    };
    // Raw results array from backend
    raw_results?: Array<{
      slot_index: number;
      uuid: string;
      setting: {
        empty?: boolean;
        fitted?: boolean;
      };
      normalised_polygon: Array<[number, number]>;
    }>;
    // Image dimensions used by backend for normalization (CRITICAL for polygon rendering)
    image_dimensions?: {
      width: number;
      height: number;
    };
    // Original template polygons for debugging
    template_polygons?: Array<Array<[number, number]>>;
  };
}

/**
 * Transform backend validation results to frontend format
 */
/**
 * Transform backend validation results to frontend format
 * 
 * Backend returns array format (same as tray_builder):
 * [
 *   {
 *     "slot_index": 0,
 *     "uuid": "5530-T-819Y",
 *     "setting": { "empty": false, "fitted": true },
 *     "normalised_polygon": [[x, y], [x, y], ...]  // Normalized 0-1 coordinates
 *   },
 *   ...
 * ]
 * 
 * This matches exactly what tray_builder receives from /compat endpoint.
 */
function transformValidationResults(rawResults: any): ValidationRunResponse['validation_results'] {
  console.log('🔵 [transformValidationResults] Input:', {
    type: typeof rawResults,
    isArray: Array.isArray(rawResults),
    length: Array.isArray(rawResults) ? rawResults.length : 'N/A',
    sample: rawResults && Array.isArray(rawResults) && rawResults.length > 0
      ? JSON.stringify(rawResults[0]).substring(0, 500)
      : 'null',
  });

  if (!rawResults) {
    console.warn('⚠️ [transformValidationResults] No raw results provided');
    return {
      detected_instruments: [],
      missing_instruments: [],
      raw_results: [],
    };
  }

  // Backend always returns an array (same as tray_builder)
  if (Array.isArray(rawResults)) {
    const detected: any[] = [];
    const missing: any[] = [];

    rawResults.forEach((item: any, index: number) => {
      // For debugging: allow items without uuid (they might have slot_index instead)
      if (!item) {
        console.warn(`⚠️ [transformValidationResults] Invalid item at index ${index}:`, item);
        return;
      }

      // Extract polygon - backend uses normalised_polygon (normalized 0-1 coordinates)
      const normalised_polygon = item.normalised_polygon || item.polygon;

      // For debugging: log polygon info
      if (!normalised_polygon || normalised_polygon.length === 0) {
        console.log(`🔵 [transformValidationResults] Slot ${item.slot_index}: No polygon data`);
      }

      const instrument = {
        uuid: item.uuid || `slot-${item.slot_index}`, // Use slot_index as fallback uuid for debugging
        name: item.name || item.uuid || `Slot ${item.slot_index}`, // Add name if available
        slot_index: item.slot_index,
        normalised_polygon: normalised_polygon || [], // Keep normalized coordinates (0-1 range), allow empty for debugging
        polygon: normalised_polygon || [], // Alias for compatibility
        setting: item.setting,
        confidence: item.confidence,
      };

      // Categorize based on setting (same logic as tray_builder)
      // empty=true → missing instrument
      // fitted=true → detected instrument
      // empty=false AND fitted=false → wrong/misfit (don't add to detected or missing)
      if (item.setting?.empty === true) {
        missing.push(instrument);
      } else if (item.setting?.fitted === true) {
        detected.push(instrument);
      } else {
        // Wrong/misfit - don't add to detected or missing, just keep in raw_results
        // This is correct behavior: wrong predictions should not be counted as detected
        console.log(`ℹ️ [transformValidationResults] Slot ${item.slot_index}: Wrong/misfit status (not counted as detected):`, item.setting);
        // Don't push to detected or missing - it stays in raw_results only
      }
    });

    console.log('✅ [transformValidationResults] Transformed:', {
      total: rawResults.length,
      detected: detected.length,
      missing: missing.length,
      sampleDetected: detected[0] ? {
        uuid: detected[0].uuid,
        hasPolygon: !!detected[0].normalised_polygon,
        polygonLength: detected[0].normalised_polygon?.length || 0,
        firstPoint: detected[0].normalised_polygon?.[0],
        setting: detected[0].setting,
      } : null,
      sampleMissing: missing[0] ? {
        uuid: missing[0].uuid,
        hasPolygon: !!missing[0].normalised_polygon,
        polygonLength: missing[0].normalised_polygon?.length || 0,
        firstPoint: missing[0].normalised_polygon?.[0],
        setting: missing[0].setting,
      } : null,
    });

    return {
      detected_instruments: detected,
      missing_instruments: missing,
      raw_results: rawResults, // Keep raw results array for polygon extraction (same as tray_builder)
      // Note: image_dimensions will be added by runValidation after this transformation
    };
  }

  // If already in frontend format (shouldn't happen, but handle it)
  console.log('⚠️ [transformValidationResults] Results not an array, returning as-is');
  return rawResults;
}

export interface ValidationCaptureRequest {
  tray_type: string;
  instance?: string;
  level: string;
  context: 'Check-in' | 'Check-out' | 'Spot-check';
  base64: string;
  validation_results?: any;
  user_resolutions?: Array<{
    instrument_uuid: string;
    resolution: 'present' | 'missing' | 'defect';
  }>;
  additional_instruments?: Array<{
    uuid: string;
    name: string;
    slot_id?: string;
  }>;
  notes?: string;
  timestamp?: number;
  user_id?: string;
}

export interface ValidationCaptureResponse {
  capture_id?: string;
  sample_id?: string;
  status: string;
}

export interface ValidationRecordRequest {
  tray_type: string;
  instance?: string;
  level: string;
  context: 'Check-in' | 'Check-out' | 'Spot-check';
  validation_status: 'pass' | 'fail' | 'partial';
  instruments: Array<{
    uuid: string;
    status: 'detected' | 'missing';
    user_resolution?: 'present' | 'missing' | 'defect';
    confidence?: number;
  }>;
  timestamp?: number;
  user_id?: string;
  history?: any; // SPD workflow data
}

export interface ValidationRecordResponse {
  record_id?: string;
  status: string;
}

/**
 * Validation Service
 * Handles validation-related API calls
 */
export class ValidationService {
  /**
   * Run validation on an image
   * Endpoint: POST /api/v2/validations/runs/compat
   */
  async runValidation(request: ValidationRunRequest): Promise<ValidationRunResponse> {
    try {
      const imageSizeMB = ((request.image_data.length * 3) / 4 / (1024 * 1024)).toFixed(2);
      // Log ML API base URL (access via APP_CONFIG since baseURL is private)
      const { APP_CONFIG } = await import('../utils/config');
      console.log('🔵 [ValidationService] Running validation...', {
        tray_type: request.tray_type,
        level: request.level,
        image_size: `${imageSizeMB}MB`,
        mlApiBaseUrl: APP_CONFIG.mlApiBaseUrl,
        feature_flags: request.feature_flags, // Log feature flags to verify
      });

      // Use ML API client for validation endpoints (they're on ML Lambda)
      // Use mobile-friendly endpoint that accepts tray_type, level, image_data
      // Note: This endpoint returns a streaming response, so we need to parse it
      const endpoint = '/api/v2/validations/runs/compat-mobile';
      const fullUrl = `${APP_CONFIG.mlApiBaseUrl}${endpoint}`;
      console.log('🔵 [ValidationService] Calling ML endpoint:', fullUrl);

      // Check if we have auth token before making request
      const { authService } = await import('./authService');
      const stored = await authService.getStoredTokens();
      console.log('🔵 [ValidationService] Auth check:', {
        hasTokens: !!stored,
        hasAccessToken: !!stored?.tokens?.accessToken,
        mlApiBaseUrl: APP_CONFIG.mlApiBaseUrl,
        isLocal: APP_CONFIG.isLocalInference(),
      });

      const response = await mlApiClient.post(
        endpoint,
        request
      );

      console.log('🔵 [ValidationService] Received response, type:', typeof response);

      // Parse streaming response format: "0:10\n1:10\n...\n10:10\n[{...}]\n"
      // This matches exactly how tray_builder parses the /compat endpoint
      let validationResults: any = null;

      console.log('🔵 [ValidationService] Raw response type:', typeof response);
      const responsePreview = typeof response === 'string' 
        ? response.substring(0, 1000) 
        : JSON.stringify(response).substring(0, 1000);
      console.log('🔵 [ValidationService] Raw response (first 1000 chars):', responsePreview);
      console.log('🔵 [ValidationService] Raw response length:', typeof response === 'string' ? response.length : 'N/A');

      // Extract image dimensions from response (if provided by backend)
      let imageDimensions: { width: number; height: number } | null = null;
      let templatePolygons: Array<Array<[number, number]>> | null = null;

      if (typeof response === 'string') {
        // Response is a string (streaming format from /compat endpoint)
        // Format: "0:10\n1:10\n...\n10:10\nIMAGE_DIMENSIONS:width:height\n[{...results array...}]\n"
        const rawLines = (response as string).split('\n');
        console.log('🔵 [ValidationService] Total raw lines (split by \\n):', rawLines.length);
        console.log('🔵 [ValidationService] Response string length:', (response as string).length);

        const lines = rawLines.filter(line => line.trim());
        console.log('🔵 [ValidationService] Filtered non-empty lines:', lines.length);
        console.log('🔵 [ValidationService] All lines:', lines.map(l => l.substring(0, 100)));

        // Extract image dimensions from metadata line
        for (const line of lines) {
          const trimmed = line.trim();
          console.log('🔍 [ValidationService] Inspecting line:', trimmed.substring(0, 50));

          if (trimmed.startsWith('IMAGE_DIMENSIONS:')) {
            const parts = trimmed.substring('IMAGE_DIMENSIONS:'.length).split(':');
            console.log('✅ [ValidationService] Found IMAGE_DIMENSIONS line, parts:', parts);
            if (parts.length === 2) {
              const width = parseInt(parts[0], 10);
              const height = parseInt(parts[1], 10);
              if (!isNaN(width) && !isNaN(height) && width > 0 && height > 0) {
                imageDimensions = { width, height };
                console.log('✅ [ValidationService] Successfully extracted image dimensions:', imageDimensions);
              } else {
                console.error('🔴 [ValidationService] Invalid dimension values:', parts);
              }
            } else {
              console.error('🔴 [ValidationService] IMAGE_DIMENSIONS line has wrong number of parts:', parts.length);
            }
          } else if (trimmed.startsWith('TEMPLATE_POLYGONS:')) {
            const jsonText = trimmed.substring('TEMPLATE_POLYGONS:'.length);
            try {
              const parsed = JSON.parse(jsonText);
              if (Array.isArray(parsed)) {
                templatePolygons = parsed;
                console.log('✅ [ValidationService] Found TEMPLATE_POLYGONS metadata:', parsed.length, 'polygons');
              }
            } catch (e) {
              console.error('🔴 [ValidationService] Failed to parse TEMPLATE_POLYGONS JSON:', e);
            }
          }
        }

        // Find the last line that is a JSON array (the results)
        // tray_builder does the same - finds the last JSON line
        for (let i = lines.length - 1; i >= 0; i--) {
          const line = lines[i].trim();

          // Skip progress lines (e.g., "0:10", "1:10", "10:10")
          if (/^\d+:\d+$/.test(line)) {
            continue;
          }

          // Skip image dimensions metadata line
          if (line.startsWith('IMAGE_DIMENSIONS:')) {
            continue;
          }

          // Try to parse as JSON array (expected format from backend)
          try {
            const parsed = JSON.parse(line);

            // Backend returns array: [{ slot_index, uuid, setting: {empty, fitted}, normalised_polygon }]
            if (Array.isArray(parsed)) {
              validationResults = parsed;
              console.log('✅ [ValidationService] Found results array with', parsed.length, 'items');

              // Log first result to verify structure
              if (parsed.length > 0) {
                const first = parsed[0];
                console.log('🔵 [ValidationService] First result structure:', {
                  hasSlotIndex: 'slot_index' in first,
                  hasUuid: 'uuid' in first,
                  hasSetting: 'setting' in first,
                  hasPolygon: 'normalised_polygon' in first,
                  polygonLength: first.normalised_polygon?.length || 0,
                  setting: first.setting,
                  uuid: first.uuid,
                });
              }
              break;
            } else if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
              // Fallback: could be an object (shouldn't happen with /compat, but handle it)
              validationResults = parsed;
              console.log('⚠️ [ValidationService] Found object instead of array');
              break;
            }
          } catch (e) {
            // Not valid JSON, continue to next line
            console.log('⚠️ [ValidationService] Failed to parse line as JSON:', line.substring(0, 100));
          }
        }
      } else if ((response as any).validation_results) {
        // Response is already parsed (shouldn't happen with streaming, but handle it)
        validationResults = (response as any).validation_results;
      } else if (Array.isArray(response)) {
        // Response is directly an array (shouldn't happen with streaming, but handle it)
        validationResults = response;
      }

      if (!validationResults) {
        console.error('🔴 [ValidationService] No validation results found in response');
        console.error('🔴 [ValidationService] Response type:', typeof response);
        console.error('🔴 [ValidationService] Response length:', typeof response === 'string' ? response.length : 'N/A');
        console.error('🔴 [ValidationService] Full response:', response);
        
        // Check if we only got progress lines (backend might have failed silently)
        if (typeof response === 'string') {
          const lines = response.split('\n').filter(l => l.trim());
          const onlyProgress = lines.every(line => /^\d+:\d+$/.test(line.trim()));
          if (onlyProgress && lines.length > 0) {
            console.error('🔴 [ValidationService] Backend only returned progress lines, no JSON results. This suggests the backend failed after starting validation.');
            throw new Error('Backend validation failed silently. Only progress updates were received, but no results. This may indicate a backend error on the second inference. Check backend logs.');
          }
        }
        
        throw new Error('No validation results returned from server. Check console for response details.');
      }

      // Ensure we have an array (backend always returns array)
      if (!Array.isArray(validationResults)) {
        console.warn('⚠️ [ValidationService] Results is not an array, wrapping:', typeof validationResults);
        validationResults = [validationResults];
      }

      // Transform backend format to frontend format
      const transformedResults = transformValidationResults(validationResults);

      // Add image dimensions to transformed results (if extracted from response)
      if (imageDimensions) {
        transformedResults.image_dimensions = imageDimensions;
        console.log('✅ [ValidationService] Added image dimensions to response:', imageDimensions);
      } else {
        console.warn('⚠️ [ValidationService] No image dimensions found in backend response - polygons may render incorrectly!');
      }

      // Add template polygons for debugging
      if (templatePolygons) {
        transformedResults.template_polygons = templatePolygons;
      }

      console.log('✅ [ValidationService] Validation complete', {
        detected: transformedResults.detected_instruments?.length || 0,
        missing: transformedResults.missing_instruments?.length || 0,
        rawResults: Array.isArray(validationResults) ? validationResults.length : 'not array',
        imageDimensions: transformedResults.image_dimensions || 'not provided',
      });

      return {
        validation_results: transformedResults,
      } as ValidationRunResponse;
    } catch (error: any) {
      console.error('🔴 [ValidationService] Validation failed:', error);

      // Handle 401 Unauthorized (token expired)
      if (error.status === 401 || error.code === 'UNAUTHORIZED') {
        throw {
          ...error,
          message: 'Your session has expired. Please log in again.',
          shouldRelogin: true,
        };
      }

      throw error;
    }
  }

  /**
   * Save validation capture data
   * Endpoint: POST /api/v2/validations/capture
   */
  async saveCapture(request: ValidationCaptureRequest): Promise<ValidationCaptureResponse> {
    try {
      console.log('🔵 [ValidationService] Saving capture...', {
        tray_type: request.tray_type,
        level: request.level,
        context: request.context,
      });

      // Use ML API client for validation endpoints (they're on ML Lambda)
      const response = await mlApiClient.post<ValidationCaptureResponse>(
        '/api/v2/validations/capture',
        request
      );

      console.log('✅ [ValidationService] Capture saved', {
        capture_id: response.capture_id,
        sample_id: response.sample_id,
      });

      return response;
    } catch (error: any) {
      console.error('🔴 [ValidationService] Failed to save capture:', error);
      throw error;
    }
  }

  /**
   * Save validation record
   * Endpoint: POST /api/v2/validations/records
   */
  async saveRecord(request: ValidationRecordRequest): Promise<ValidationRecordResponse> {
    try {
      console.log('🔵 [ValidationService] Saving record...', {
        tray_type: request.tray_type,
        level: request.level,
        status: request.validation_status,
      });

      // Use ML API client for validation endpoints (they're on ML Lambda)
      const response = await mlApiClient.post<ValidationRecordResponse>(
        '/api/v2/validations/records',
        request
      );

      console.log('✅ [ValidationService] Record saved', {
        record_id: response.record_id,
      });

      return response;
    } catch (error: any) {
      console.error('🔴 [ValidationService] Failed to save record:', error);
      throw error;
    }
  }

  /**
   * Submit validation (saves both capture and record)
   * Saves sequentially to avoid race conditions and better error handling
   */
  async submitValidation(
    captureRequest: ValidationCaptureRequest,
    recordRequest: ValidationRecordRequest
  ): Promise<{ capture: ValidationCaptureResponse; record: ValidationRecordResponse }> {
    try {
      console.log('🔵 [ValidationService] Submitting validation...');

      // Save sequentially (capture first, then record) to avoid race conditions
      // and provide better error messages
      const capture = await this.saveCapture(captureRequest);
      console.log('✅ [ValidationService] Capture saved, now saving record...');

      const record = await this.saveRecord(recordRequest);
      console.log('✅ [ValidationService] Record saved');

      console.log('✅ [ValidationService] Validation submitted successfully');

      return { capture, record };
    } catch (error: any) {
      console.error('🔴 [ValidationService] Failed to submit validation:', error);

      // Provide more helpful error messages
      if (error.status === 401 || error.code === 'UNAUTHORIZED') {
        throw {
          ...error,
          message: 'Your session has expired. Please log in again.',
          shouldRelogin: true,
        };
      }

      throw error;
    }
  }
}

export const validationService = new ValidationService();

