import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { AuthState, User, AuthTokens, Client } from '../types/auth';

const initialState: AuthState = {
  isAuthenticated: false,
  isLoading: false,
  user: null,
  tokens: null,
  selectedClient: null,
  error: null,
  overrideMode: false, // Bypass authentication (similar to tray_builder machine config override)
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setLoading: (state, action: PayloadAction<boolean>) => {
      state.isLoading = action.payload;
    },
    setClient: (state, action: PayloadAction<Client>) => {
      state.selectedClient = action.payload;
      state.error = null;
    },
    setTokens: (state, action: PayloadAction<AuthTokens>) => {
      state.tokens = action.payload;
      state.isAuthenticated = true;
      state.error = null;
    },
    setUser: (state, action: PayloadAction<User>) => {
      state.user = action.payload;
      state.isAuthenticated = true;
      state.error = null;
    },
    loginSuccess: (state, action: PayloadAction<{ user: User; tokens: AuthTokens }>) => {
      state.user = action.payload.user;
      state.tokens = action.payload.tokens;
      state.isAuthenticated = true;
      state.isLoading = false;
      state.error = null;
      // Preserve selectedClient from user if not already set
      if (!state.selectedClient && action.payload.user.client) {
        state.selectedClient = action.payload.user.client as Client;
      }
    },
    logout: (state) => {
      state.isAuthenticated = false;
      state.user = null;
      state.tokens = null;
      state.selectedClient = null;
      state.error = null;
      state.overrideMode = false; // Clear override mode on logout
    },
    setError: (state, action: PayloadAction<string | null>) => {
      state.error = action.payload;
      state.isLoading = false;
    },
    refreshTokens: (state, action: PayloadAction<AuthTokens>) => {
      state.tokens = action.payload;
      state.error = null;
    },
    enableOverride: (state, action: PayloadAction<{ client: Client }>) => {
      // Enable override mode - bypass authentication
      state.overrideMode = true;
      state.selectedClient = action.payload.client;
      state.isAuthenticated = true;
      state.isLoading = false;
      state.error = null;
      // Create a mock user for override mode
      state.user = {
        id: 'override-user',
        email: 'override@scalpel.local',
        name: 'Override Mode',
        client: action.payload.client,
        poolId: '',
      };
      state.tokens = null; // No tokens in override mode
    },
    disableOverride: (state) => {
      state.overrideMode = false;
      state.isAuthenticated = false;
      state.user = null;
      state.tokens = null;
    },
  },
});

export const {
  setLoading,
  setClient,
  setTokens,
  setUser,
  loginSuccess,
  logout,
  setError,
  refreshTokens,
  enableOverride,
  disableOverride,
} = authSlice.actions;

export default authSlice.reducer;

