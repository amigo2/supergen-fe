import { configureStore } from '@reduxjs/toolkit';
import authReducer from './authSlice';
import trayReducer from './traySlice';
import validationReducer from './validationSlice';

export const store = configureStore({
  reducer: {
    auth: authReducer,
    tray: trayReducer,
    validation: validationReducer,
  },
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;

