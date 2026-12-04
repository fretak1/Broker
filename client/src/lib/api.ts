import axios from 'axios';

export const API_BASE_URL = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:5000';
export const AUTH_TOKEN_KEY = 'auth_token';

export const API_ROUTES = {
  AUTH: `${API_BASE_URL}/api/auth`,
  USER: `${API_BASE_URL}/api/user`,
  LISTINGS: `${API_BASE_URL}/api/listings`,
  MATCHES: `${API_BASE_URL}/api/matches`,
  UNLOCKS: `${API_BASE_URL}/api/unlocks`,
  WALLET: `${API_BASE_URL}/api/wallet`,
  PAYMENTS: `${API_BASE_URL}/api/payments`,
  NOTIFICATIONS: `${API_BASE_URL}/api/notifications`,
  ADMIN: `${API_BASE_URL}/api/admin`,
  UPLOAD: `${API_BASE_URL}/api/upload`,
  FEEDBACK: `${API_BASE_URL}/api/feedback`,
} as const;

const PROTECTED_PATHS = ['/post', '/matches', '/network', '/me', '/admin', '/checkout'];

export const createApi = (baseURL: string = API_BASE_URL) => {
  const client = axios.create({
    baseURL,
    withCredentials: true,
    timeout: 25000,
  });

  client.interceptors.request.use(
    (config) => {
      if (typeof window !== 'undefined') {
        const token = window.localStorage.getItem(AUTH_TOKEN_KEY);
        if (token) {
          config.headers.Authorization = `Bearer ${token}`;
        }
      }
      return config;
    },
    (error) => Promise.reject(error)
  );

  client.interceptors.response.use(
    (response) => response,
    (error) => {
      if (typeof window !== 'undefined' && error.response?.status === 401) {
        const url: string = error.config?.url || '';
        const isAuthProbe =
          url.includes('/auth/me') ||
          url.includes('/user/me') ||
          url.includes('/login-broker') ||
          url.includes('/register-broker');

        if (!isAuthProbe) {
          window.localStorage.removeItem(AUTH_TOKEN_KEY);
          document.cookie = 'user-role=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT';

          const pathname = window.location.pathname;
          const method = error.config?.method?.toUpperCase();
          const isProtected = PROTECTED_PATHS.some((p) => pathname.startsWith(p));
          const isMutation = Boolean(method && method !== 'GET');

          if ((isProtected || isMutation) && pathname !== '/login') {
            window.location.href = '/login';
          }
        }
      }
      return Promise.reject(error);
    }
  );

  return client;
};

export const api = createApi();
