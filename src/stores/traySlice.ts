import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { Tray, TrayInstance } from '../types/validation';

export interface TrayState {
  trays: Tray[];
  instances: Record<string, TrayInstance[]>; // Key: trayId, Value: instances
  selectedTray: Tray | null;
  selectedInstance: TrayInstance | null;
  selectedLevel: number | null;
  isLoading: boolean;
  error: string | null;
  searchTerm: string;
  filteredTrays: Tray[];
}

const initialState: TrayState = {
  trays: [],
  instances: {},
  selectedTray: null,
  selectedInstance: null,
  selectedLevel: null,
  isLoading: false,
  error: null,
  searchTerm: '',
  filteredTrays: [],
};

const traySlice = createSlice({
  name: 'tray',
  initialState,
  reducers: {
    setLoading: (state, action: PayloadAction<boolean>) => {
      state.isLoading = action.payload;
    },
    setTrays: (state, action: PayloadAction<Tray[]>) => {
      state.trays = action.payload;
      // If there's a search term, the backend already filtered, so show all returned trays
      // Otherwise, show all trays
      state.filteredTrays = action.payload;
      state.error = null;
    },
    setInstances: (state, action: PayloadAction<{ trayId: string; instances: TrayInstance[] }>) => {
      state.instances[action.payload.trayId] = action.payload.instances;
    },
    selectTray: (state, action: PayloadAction<Tray>) => {
      state.selectedTray = action.payload;
      state.selectedInstance = null; // Reset instance when tray changes
      state.selectedLevel = null; // Reset level when tray changes
    },
    selectInstance: (state, action: PayloadAction<TrayInstance>) => {
      state.selectedInstance = action.payload;
      state.selectedLevel = null; // Reset level when instance changes
    },
    selectLevel: (state, action: PayloadAction<number>) => {
      state.selectedLevel = action.payload;
    },
    setSearchTerm: (state, action: PayloadAction<string>) => {
      state.searchTerm = action.payload;
      // Note: Backend handles filtering when searchTerm is provided
      // This frontend filtering is a fallback for client-side filtering
      // When backend search is used, filteredTrays is set by setTrays with backend-filtered results
      if (action.payload.trim() === '') {
        state.filteredTrays = state.trays;
      } else {
        // Frontend fallback filtering (backend search should handle this, but keep as backup)
        const term = action.payload.toLowerCase();
        state.filteredTrays = state.trays.filter(
          (tray) =>
            tray.name.toLowerCase().includes(term) ||
            tray.type.toLowerCase().includes(term) ||
            tray.id.toLowerCase().includes(term) ||
            (tray.manufacturer && tray.manufacturer.toLowerCase().includes(term))
        );
      }
    },
    clearSelection: (state) => {
      state.selectedTray = null;
      state.selectedInstance = null;
      state.selectedLevel = null;
      // Ensure filteredTrays is synced with trays when clearing selection
      if (state.searchTerm.trim() === '') {
        state.filteredTrays = state.trays;
      }
    },
    setError: (state, action: PayloadAction<string | null>) => {
      state.error = action.payload;
      state.isLoading = false;
    },
  },
});

export const {
  setLoading,
  setTrays,
  setInstances,
  selectTray,
  selectInstance,
  selectLevel,
  setSearchTerm,
  clearSelection,
  setError,
} = traySlice.actions;

export default traySlice.reducer;

