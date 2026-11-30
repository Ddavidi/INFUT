// Auth API calls
import api from './api';
import { AuthResponse, ProfileExtras } from '../types';

export async function registerUser(
  name: string,
  email: string,
  password: string,
  extras: ProfileExtras = {}
): Promise<AuthResponse> {
  const response = await api.post('/auth/register', { name, email, password, ...extras });
  return response.data;
}

export async function verifyEmailCode(code: string): Promise<AuthResponse> {
  const response = await api.post('/auth/verify-email', { code });
  return response.data;
}

export async function resendEmailCode(): Promise<void> {
  await api.post('/auth/resend-code');
}

export async function forgotPassword(email: string): Promise<void> {
  await api.post('/auth/forgot-password', { email });
}

export async function resetPassword(email: string, code: string, newPassword: string): Promise<AuthResponse> {
  const response = await api.post('/auth/reset-password', { email, code, newPassword });
  return response.data;
}

export async function loginUser(email: string, password: string): Promise<AuthResponse> {
  const response = await api.post('/auth/login', { email, password });
  return response.data;
}