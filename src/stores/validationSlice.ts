import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { ValidationRunResponse } from '../services/validationService';

export interface UserResolution {
  instrument_uuid: string;
  resolution: 'present' | 'missing' | 'defect';
}

export interface AdditionalInstrument {
  uuid: string;
  name: string;
  slot_id?: string;
}

export interface ValidationState {
  // Image data
  imageUri: string | null;
  imageBase64: string | null;
  imageWidth: number | null;
  imageHeight: number | null;
  
  // Validation results
  validationResults: ValidationRunResponse['validation_results'] | null;
  isLoading: boolean;
  error: string | null;
  
  // User interactions
  userResolutions: UserResolution[];
  additionalInstruments: AdditionalInstrument[];
  notes: string;
  
  // Resolved issues tracking
  resolvedIssues: string[]; // UUIDs of resolved instruments
  allResolved: boolean; // Whether all issues have been resolved
  
  // Submission state
  isSubmitting: boolean;
  submitError: string | null;
  submitSuccess: boolean;
}

const initialState: ValidationState = {
  imageUri: null,
  imageBase64: null,
  imageWidth: null,
  imageHeight: null,
  validationResults: null,
  isLoading: false,
  error: null,
  userResolutions: [],
  additionalInstruments: [],
  notes: '',
  resolvedIssues: [],
  allResolved: false,
  isSubmitting: false,
  submitError: null,
  submitSuccess: false,
};

const validationSlice = createSlice({
  name: 'validation',
  initialState,
  reducers: {
    setImage: (
      state,
      action: PayloadAction<{
        uri: string;
        base64: string;
        width: number;
        height: number;
      }>
    ) => {
      state.imageUri = action.payload.uri;
      state.imageBase64 = action.payload.base64;
      state.imageWidth = action.payload.width;
      state.imageHeight = action.payload.height;
      // Reset validation results when new image is set
      state.validationResults = null;
      state.error = null;
      state.userResolutions = [];
      state.additionalInstruments = [];
      state.notes = '';
      state.submitSuccess = false;
    },
    setValidationLoading: (state, action: PayloadAction<boolean>) => {
      state.isLoading = action.payload;
      if (action.payload) {
        state.error = null;
      }
    },
    setValidationResults: (
      state,
      action: PayloadAction<ValidationRunResponse['validation_results']>
    ) => {
      state.validationResults = action.payload;
      state.isLoading = false;
      state.error = null;
    },
    setValidationError: (state, action: PayloadAction<string>) => {
      state.error = action.payload;
      state.isLoading = false;
    },
    addUserResolution: (state, action: PayloadAction<UserResolution>) => {
      const existingIndex = state.userResolutions.findIndex(
        (r) => r.instrument_uuid === action.payload.instrument_uuid
      );
      if (existingIndex >= 0) {
        state.userResolutions[existingIndex] = action.payload;
      } else {
        state.userResolutions.push(action.payload);
      }
      // Mark as resolved if user provided a resolution
      if (!state.resolvedIssues.includes(action.payload.instrument_uuid)) {
        state.resolvedIssues.push(action.payload.instrument_uuid);
      }
      // Check if all issues are resolved
      state.allResolved = checkAllResolved(state);
    },
    resolveAllIssues: (state) => {
      // Mark all missing instruments as resolved
      if (state.validationResults?.missing_instruments) {
        state.validationResults.missing_instruments.forEach((inst) => {
          if (!state.resolvedIssues.includes(inst.uuid)) {
            state.resolvedIssues.push(inst.uuid);
          }
          // Add default resolution if not already present
          const existingResolution = state.userResolutions.find(
            (r) => r.instrument_uuid === inst.uuid
          );
          if (!existingResolution) {
            state.userResolutions.push({
              instrument_uuid: inst.uuid,
              resolution: 'missing', // Default resolution
            });
          }
        });
      }
      state.allResolved = checkAllResolved(state);
    },
    removeUserResolution: (state, action: PayloadAction<string>) => {
      state.userResolutions = state.userResolutions.filter(
        (r) => r.instrument_uuid !== action.payload
      );
    },
    addAdditionalInstrument: (state, action: PayloadAction<AdditionalInstrument>) => {
      state.additionalInstruments.push(action.payload);
    },
    removeAdditionalInstrument: (state, action: PayloadAction<string>) => {
      state.additionalInstruments = state.additionalInstruments.filter(
        (i) => i.uuid !== action.payload
      );
    },
    setNotes: (state, action: PayloadAction<string>) => {
      state.notes = action.payload;
    },
    setSubmitting: (state, action: PayloadAction<boolean>) => {
      state.isSubmitting = action.payload;
      if (action.payload) {
        state.submitError = null;
        state.submitSuccess = false;
      }
    },
    setSubmitSuccess: (state) => {
      state.submitSuccess = true;
      state.isSubmitting = false;
      state.submitError = null;
    },
    setSubmitError: (state, action: PayloadAction<string>) => {
      state.submitError = action.payload;
      state.isSubmitting = false;
    },
    clearValidation: (state) => {
      return initialState;
    },
  },
});

// Helper function to check if all issues are resolved
function checkAllResolved(state: ValidationState): boolean {
  if (!state.validationResults?.missing_instruments) {
    return true; // No missing instruments means all resolved
  }
  const missingUuids = state.validationResults.missing_instruments.map((inst) => inst.uuid);
  return missingUuids.every((uuid) => state.resolvedIssues.includes(uuid));
}

export const {
  setImage,
  setValidationLoading,
  setValidationResults,
  setValidationError,
  addUserResolution,
  removeUserResolution,
  resolveAllIssues,
  addAdditionalInstrument,
  removeAdditionalInstrument,
  setNotes,
  setSubmitting,
  setSubmitSuccess,
  setSubmitError,
  clearValidation,
} = validationSlice.actions;

export default validationSlice.reducer;

