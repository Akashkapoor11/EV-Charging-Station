import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import type { AppUser } from '../../types/domain';

interface AuthState { user: AppUser | null; authenticated: boolean; bootstrapping: boolean; }
const initialState: AuthState = { user: null, authenticated: false, bootstrapping: true };

const authSlice = createSlice({
  name: 'auth', initialState,
  reducers: {
    setSession(state, action: PayloadAction<{ user: AppUser }>) { state.user = action.payload.user; state.authenticated = true; state.bootstrapping = false; },
    clearSession(state) { state.user = null; state.authenticated = false; state.bootstrapping = false; },
    finishBootstrap(state) { state.bootstrapping = false; },
  },
});
export const { setSession, clearSession, finishBootstrap } = authSlice.actions;
export default authSlice.reducer;
