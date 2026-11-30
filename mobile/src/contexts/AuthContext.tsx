// Auth Context - Global authentication state (Issue #17)
import React, { createContext, useState, useEffect, useCallback } from 'react';
import { User, AuthResponse, ProfileExtras } from '../types';
import { saveToken, getToken, removeToken, saveUser, getUser, removeUser, clearAll } from '../utils/storage';
import { loginUser, registerUser, resendEmailCode, verifyEmailCode } from '../services/authService';
import { getProfile } from '../services/userService';

interface AuthContextData {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  /** logado, mas falta confirmar o e-mail */
  needsEmailVerification: boolean;
  verifyEmail: (code: string) => Promise<void>;
  /** entra com uma resposta de login pronta (ex.: depois de trocar a senha) */
  applyAuthResponse: (response: AuthResponse) => Promise<void>;
  resendVerificationCode: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (name: string, email: string, password: string, extras?: ProfileExtras) => Promise<void>;
  signOut: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextData>({} as AuthContextData);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Load saved session on app start and sync profile with backend
  useEffect(() => {
    async function loadStoredSession() {
      try {
        const storedToken = await getToken();
        const storedUser = await getUser();
        
        if (storedToken && storedUser) {
          setToken(storedToken);
          setUser(storedUser);
          try {
            if (storedUser.emailVerified === false) throw Object.assign(new Error('unverified'), { skip: true });
            const freshUser = await getProfile();
            setUser(freshUser);
            await saveUser(freshUser);
          } catch (err: any) {
            if (err?.skip) return;
            if (err?.response?.status === 401) {
              setToken(null);
              setUser(null);
              await clearAll();
            }
          }
        }
      } catch (error) {
        console.error('Error loading session:', error);
      } finally {
        setIsLoading(false);
      }
    }
    loadStoredSession();
  }, []);

  const handleAuth = useCallback(async (response: AuthResponse) => {
    setToken(response.token);
    setUser(response.user);
    await saveToken(response.token);
    await saveUser(response.user);
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const response = await loginUser(email, password);
    await handleAuth(response);
  }, [handleAuth]);

  const signUp = useCallback(async (name: string, email: string, password: string, extras?: ProfileExtras) => {
    const response = await registerUser(name, email, password, extras);
    await handleAuth(response);
  }, [handleAuth]);

  const verifyEmail = useCallback(async (code: string) => {
    const response = await verifyEmailCode(code);
    await handleAuth(response);
  }, [handleAuth]);

  const resendVerificationCode = useCallback(async () => {
    await resendEmailCode();
  }, []);

  const signOut = useCallback(async () => {
    setToken(null);
    setUser(null);
    await clearAll();
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const updatedUser = await getProfile();
      setUser(updatedUser);
      await saveUser(updatedUser);
    } catch (error) {
      console.error('Error refreshing user:', error);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        isAuthenticated: !!token,
        needsEmailVerification: !!token && user?.emailVerified === false,
        verifyEmail,
        applyAuthResponse: handleAuth,
        resendVerificationCode,
        signIn,
        signUp,
        signOut,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}