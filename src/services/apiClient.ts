import NetInfo from '@react-native-community/netinfo';
import { APP_CONFIG } from '../utils/config';

const API_BASE_URL = APP_CONFIG.apiBaseUrl;
const ML_API_BASE_URL = APP_CONFIG.mlApiBaseUrl;

export interface ApiError {
  message: string;
  status?: number;
  code?: string;
}

class ApiClient {
  private baseURL: string;
  private getAuthToken: (() => string | null) | null = null;
  private networkCheckCache: { isConnected: boolean; timestamp: number } | null = null;
  private readonly NETWORK_CHECK_CACHE_TTL = 5000; // Cache network check for 5 seconds

  constructor(baseURL: string) {
    this.baseURL = baseURL;
  }

  setAuthTokenGetter(getter: () => string | null) {
    this.getAuthToken = getter;
  }

  private async checkNetwork(): Promise<boolean> {
    // Cache network check to avoid checking on every request
    const now = Date.now();
    if (this.networkCheckCache && (now - this.networkCheckCache.timestamp) < this.NETWORK_CHECK_CACHE_TTL) {
      return this.networkCheckCache.isConnected;
    }

    const state = await NetInfo.fetch();
    const isConnected = state.isConnected ?? false;
    this.networkCheckCache = { isConnected, timestamp: now };
    return isConnected;
  }

  private async request<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<T> {
    // Check network connectivity (cached to reduce latency)
    const isConnected = await this.checkNetwork();
    if (!isConnected) {
      throw {
        message: 'No internet connection',
        code: 'NETWORK_ERROR',
      } as ApiError;
    }

    // Get auth token
    const token = this.getAuthToken?.();
    const headers: HeadersInit = {
      'Content-Type': 'application/json',
      ...options.headers,
    };

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
      // REMOVED: Excessive logging - only log for non-health endpoints
      // console.log(`🔵 [API] Token found, adding to Authorization header`, {
      //   tokenLength: token.length,
      //   tokenPreview: token.substring(0, 30) + '...',
      //   endpoint,
      //   baseURL: this.baseURL,
      // });
    } else {
      // Only warn for non-health endpoints (health checks don't need auth)
      if (!endpoint.includes('/health')) {
        console.warn(`⚠️ [API] No token available for request to ${endpoint}`, {
          endpoint,
          baseURL: this.baseURL,
          hasTokenGetter: !!this.getAuthToken,
        });
      }
    }

    // Remove trailing slash from baseURL and leading slash from endpoint to avoid double slashes
    const base = this.baseURL.replace(/\/+$/, ''); // Remove trailing slashes
    const path = endpoint.replace(/^\/+/, '/'); // Ensure single leading slash
    const url = `${base}${path}`;

    // REMOVED: Excessive logging for health checks - only log for actual API calls
    // Health checks are called frequently by dev tools and don't need logging
    if (!endpoint.includes('/health')) {
      console.log(`🔵 [API] ${options.method || 'GET'} ${url}`, {
        hasToken: !!token,
        tokenPreview: token ? token.substring(0, 20) + '...' : 'none',
        headers: Object.keys(headers),
      });
    }

    try {
      // Add timeout to prevent hanging requests (120 seconds for local DeepAligner)
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 120000);

      // If external signal provided, listen to it
      if (options.signal) {
        options.signal.addEventListener('abort', () => controller.abort());
      }

      const response = await fetch(url, {
        ...options,
        headers,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      // REMOVED: Excessive logging for health checks - only log for actual API calls
      if (!endpoint.includes('/health')) {
        console.log(`🔵 [API] Response: ${response.status} ${response.statusText}`, {
          url,
          status: response.status,
          ok: response.ok,
        });
      }

      if (!response.ok) {
        let errorData: any = {};
        try {
          const text = await response.text();
          if (text) {
            errorData = JSON.parse(text);
          }
        } catch {
          // If JSON parsing fails, use empty object
        }

        throw {
          message: errorData.message || errorData.detail || `HTTP ${response.status}: ${response.statusText}`,
          status: response.status,
          code: errorData.code || `HTTP_${response.status}`,
          details: errorData.details,
        } as ApiError;
      }

      // Handle different content types
      const contentType = response.headers.get('content-type');
      if (contentType && contentType.includes('application/json')) {
        return await response.json();
      }

      // Handle text/plain (streaming responses from validation endpoint)
      if (contentType && contentType.includes('text/plain')) {
        const text = await response.text();
        return text as T;
      }

      return {} as T;
    } catch (error) {
      if (error && typeof error === 'object' && 'message' in error) {
        throw error;
      }
      throw {
        message: error instanceof Error ? error.message : 'An unexpected error occurred',
        code: 'UNKNOWN_ERROR',
      } as ApiError;
    }
  }

  async get<T>(endpoint: string, options?: RequestInit): Promise<T> {
    return this.request<T>(endpoint, { ...options, method: 'GET' });
  }

  async post<T>(endpoint: string, data?: any, options?: RequestInit): Promise<T> {
    return this.request<T>(endpoint, {
      ...options,
      method: 'POST',
      body: data ? JSON.stringify(data) : undefined,
    });
  }

  async put<T>(endpoint: string, data?: any, options?: RequestInit): Promise<T> {
    return this.request<T>(endpoint, {
      ...options,
      method: 'PUT',
      body: data ? JSON.stringify(data) : undefined,
    });
  }

  async delete<T>(endpoint: string, options?: RequestInit): Promise<T> {
    return this.request<T>(endpoint, { ...options, method: 'DELETE' });
  }
}

export const apiClient = new ApiClient(API_BASE_URL);
// ML API client for validation endpoints (they're on ML Lambda)
export const mlApiClient = new ApiClient(ML_API_BASE_URL);
export { ApiClient }; // Export class for creating custom instances

