import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1';

export const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
});

const ACCESS_KEY = 'boundary_access_token';
const REFRESH_KEY = 'boundary_refresh_token';

export function getStoredAccessToken() {
  return localStorage.getItem(ACCESS_KEY);
}

export function setStoredTokens({ accessToken, refreshToken }) {
  if (accessToken) localStorage.setItem(ACCESS_KEY, accessToken);
  if (refreshToken) localStorage.setItem(REFRESH_KEY, refreshToken);
}

export function clearStoredTokens() {
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
}

api.interceptors.request.use((config) => {
  const token = getStoredAccessToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

let refreshPromise = null;

api.interceptors.response.use(
  (res) => res,
  async (err) => {
    const original = err.config;
    const isAuthRoute = original?.url?.includes('/auth/login') || original?.url?.includes('/auth/register') || original?.url?.includes('/auth/refresh');

    if (err.response?.status === 401 && !original?._retry && !isAuthRoute) {
      original._retry = true;
      const refreshToken = localStorage.getItem(REFRESH_KEY);
      if (refreshToken) {
        try {
          if (!refreshPromise) {
            refreshPromise = axios
              .post(`${API_BASE_URL}/auth/refresh`, { refreshToken }, { withCredentials: true })
              .then((r) => {
                setStoredTokens(r.data.data);
                return r.data.data.accessToken;
              })
              .finally(() => {
                refreshPromise = null;
              });
          }
          const newToken = await refreshPromise;
          original.headers.Authorization = `Bearer ${newToken}`;
          return api(original);
        } catch {
          clearStoredTokens();
        }
      }
    }
    return Promise.reject(err);
  }
);

export function getErrorMessage(err, fallback = 'Something went wrong. Please try again.') {
  const apiErr = err?.response?.data?.error;
  if (apiErr?.details?.length) {
    const detailText = apiErr.details
      .map((d) => (d.path ? `${d.path}: ${d.message}` : d.message))
      .join('; ');
    return `${apiErr.message}: ${detailText}`;
  }
  return apiErr?.message || err?.message || fallback;
}
