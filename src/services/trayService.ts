import { apiClient } from './apiClient';
import { Tray, TrayInstance } from '../types/validation';

export interface TrayListResponse {
  trays: Tray[];
  instances?: Record<string, TrayInstance[]>;
}

export interface TrayListRequest {
  client: string;
  operation?: 'list' | 'search';
  searchTerm?: string;
  idToken?: string; // Optional: id_token for Lambda/API Gateway authentication
}

/**
 * Tray Service
 * Handles tray-related API calls for Phase 1
 */
export class TrayService {
  /**
   * List available trays for a client
   * Endpoint: POST /api/v2/trays
   */
  async listTrays(client: string, idToken?: string): Promise<TrayListResponse> {
    try {
      const requestBody: TrayListRequest = {
        client,
        operation: 'list',
      };
      // Include id_token if provided (for Lambda/API Gateway authentication)
      if (idToken) {
        requestBody.idToken = idToken;
      }
      const response = await apiClient.post<TrayListResponse>('/api/v2/trays', requestBody);
      return response;
    } catch (error) {
      console.error('Failed to fetch trays:', error);
      throw error;
    }
  }

  /**
   * Search trays by term
   * Endpoint: POST /api/v2/trays
   */
  async searchTrays(client: string, searchTerm: string, idToken?: string): Promise<TrayListResponse> {
    try {
      const requestBody: TrayListRequest = {
        client,
        operation: 'search',
        searchTerm,
      };
      // Include id_token if provided (for Lambda/API Gateway authentication)
      if (idToken) {
        requestBody.idToken = idToken;
      }
      const response = await apiClient.post<TrayListResponse>('/api/v2/trays', requestBody);
      return response;
    } catch (error) {
      console.error('Failed to search trays:', error);
      throw error;
    }
  }

  /**
   * Get tray instances for a specific tray type
   */
  async getTrayInstances(client: string, trayId: string): Promise<TrayInstance[]> {
    try {
      const response = await apiClient.post<{ instances: TrayInstance[] }>('/api/v2/trays', {
        client,
        operation: 'instances',
        trayId,
      });
      return response.instances || [];
    } catch (error) {
      console.error('Failed to fetch tray instances:', error);
      throw error;
    }
  }
}

export const trayService = new TrayService();

