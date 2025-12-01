import { configureStore } from '@reduxjs/toolkit';
import authReducer from './authSlice';
import trayReducer from './traySlice';

export const store = configureStore({
  reducer: {
    auth: authReducer,
    tray: trayReducer,
  },
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;

