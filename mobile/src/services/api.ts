// Axios instance with JWT interceptor and automatic fallback for Web
import axios from 'axios';
import { Platform } from 'react-native';
import { clearAll, getToken } from '../utils/storage';


// Use EXPO_PUBLIC_API_URL for custom endpoints.
// On Web outside localhost, automatically use the same origin (/api) so Vercel/production works seamlessly.
function resolveApiUrl(): string {
  if (process.env.EXPO_PUBLIC_API_URL) {
    return process.env.EXPO_PUBLIC_API_URL;
  }
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location) {
    const { hostname, origin } = window.location;
    if (hostname !== 'localhost' && hostname !== '127.0.0.1') {
      return `${origin}/api`;
    }
  }
  const defaultHost = Platform.OS === 'android' ? '10.0.2.2' : 'localhost';
  return `http://${defaultHost}:3333/api`;
}

export const API_URL = resolveApiUrl();

const api = axios.create({
  baseURL: API_URL,
  // internet fraca na quadra: espera mais antes de desistir (as telas mostram 'tentar de novo')
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor - attach JWT token
api.interceptors.request.use(
  async (config) => {
    const token = await getToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor - avisa quando o backend local esta fora do ar e limpa sessao invalida (401)
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const config = error.config as any;

    // Em desenvolvimento, nunca cair para a API de producao sem avisar: isso mexeria em dados reais.
    if (!error.response && config && String(config.baseURL || api.defaults.baseURL || '').includes(':3333')) {
      console.warn(
        `[INFUT] Backend local fora do ar em ${config.baseURL || api.defaults.baseURL}. ` +
          'Suba o backend (cd backend && npm run dev) ou defina EXPO_PUBLIC_API_URL.'
      );
    }

    if (error.response?.status === 401) {
      await clearAll();
      console.warn('Token expired or invalid');
    }
    return Promise.reject(error);
  }
);

export default api;
