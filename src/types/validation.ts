// Validation and tray types for Phase 1

export interface Tray {
  id: string;
  name: string;
  type: string;
  manufacturer?: string;
  description?: string;
  imageUrl?: string;
  levels?: Record<string, any>; // Levels object with keys like "0", "1", "2"
  floating_instruments?: Record<string, any>;
  reference_path?: string;
}

export interface TrayInstance {
  id: string;
  trayId: string;
  instanceName: string;
  level?: number;
}

export interface CapturedImage {
  uri: string;
  base64?: string;
  width: number;
  height: number;
  size: number; // Size in bytes
  quality: number; // JPEG quality (85-90%)
  compressed: boolean;
}

export interface ValidationContext {
  type: 'spot-check' | 'capture' | 'check-in' | 'check-out';
  trayId: string;
  instanceId?: string;
  level?: number;
}

export interface ValidationResult {
  success: boolean;
  results?: any; // ML inference results
  errors?: string[];
  imageId?: string;
}

