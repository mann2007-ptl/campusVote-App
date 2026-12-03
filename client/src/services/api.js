import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform, NativeModules } from 'react-native';
import Constants from 'expo-constants';

const RENDER_API_URL = 'https://campusvote-app-1.onrender.com/api';
const ACTIVE_WIFI_IP = '192.168.1.119';

export const isValidIpv4 = (ip) => {
  if (!ip || typeof ip !== 'string') return false;
  const parts = ip.split('.');
  if (parts.length !== 4) return false;
  return parts.every((p) => {
    const n = Number(p);
    return !isNaN(n) && n >= 0 && n <= 255;
  }) && ip !== '127.0.0.1' && !ip.startsWith('169.254');
};

export const getHostIp = () => {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.location?.hostname) {
      return window.location.hostname;
    }
    return 'localhost';
  }

  const scriptUrl = NativeModules?.SourceCode?.scriptURL || '';
  if (scriptUrl && scriptUrl.includes('://')) {
    const afterScheme = scriptUrl.split('://')[1] || '';
    const hostWithPort = afterScheme.split('/')[0] || '';
    const host = hostWithPort.split(':')[0];
    if (isValidIpv4(host)) {
      return host;
    }
  }

  const hostUri =
    Constants.expoConfig?.hostUri ||
    Constants.expoGoConfig?.debuggerHost ||
    Constants.manifest2?.extra?.expoGo?.debuggerHost ||
    Constants.manifest?.debuggerHost ||
    Constants.experienceUrl ||
    '';

  if (hostUri) {
    const cleanHostUri = hostUri.includes('://') ? hostUri.split('://')[1] : hostUri;
    const host = cleanHostUri.split(':')[0];
    if (isValidIpv4(host)) {
      return host;
    }
  }

  return ACTIVE_WIFI_IP;
};

export const getDynamicBaseUrl = () => {
  return RENDER_API_URL;
};

export const DEFAULT_BASE_URL = getDynamicBaseUrl();

const resolveActiveApiUrl = async () => {
  const dynamicUrl = getDynamicBaseUrl();
  const customUrl = await AsyncStorage.getItem('server_url');
  const isInvalidCustom =
    !customUrl ||
    !customUrl.startsWith('http') ||
    customUrl.includes('exp.direct') ||
    customUrl.includes('expo.dev') ||
    customUrl.includes('192.168.') ||
    customUrl.includes('10.89.') ||
    customUrl.includes('campusvote-backend.onrender.com');

  if (isInvalidCustom) {
    await AsyncStorage.setItem('server_url', dynamicUrl);
    return dynamicUrl;
  }
  return customUrl;
};

export const getV2RootUrl = async () => {
  const v1Url = await resolveActiveApiUrl();
  return `${v1Url.replace(/\/api\/?$/, '')}/api/v2`;
};

const api = axios.create({
  baseURL: DEFAULT_BASE_URL,
  timeout: 20000,
});

export const apiV2 = axios.create({
  baseURL: `${DEFAULT_BASE_URL.replace(/\/api\/?$/, '')}/api/v2`,
  timeout: 25000,
});

export const anonApiV2 = axios.create({
  baseURL: `${DEFAULT_BASE_URL.replace(/\/api\/?$/, '')}/api/v2`,
  timeout: 25000,
});

api.interceptors.request.use(async (config) => {
  const activeUrl = await resolveActiveApiUrl();
  config.baseURL = activeUrl;
  api.defaults.baseURL = activeUrl;

  const token = await AsyncStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiV2.interceptors.request.use(async (config) => {
  const v2Url = await getV2RootUrl();
  config.baseURL = v2Url;
  apiV2.defaults.baseURL = v2Url;

  const token = await AsyncStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

anonApiV2.interceptors.request.use(async (config) => {
  const v2Url = await getV2RootUrl();
  config.baseURL = v2Url;
  anonApiV2.defaults.baseURL = v2Url;
  if (config.headers?.Authorization) {
    delete config.headers.Authorization;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    if (error.response?.status === 401 && originalRequest && !originalRequest._refreshTried) {
      originalRequest._refreshTried = true;
      const refreshToken = await AsyncStorage.getItem('refresh_token');
      if (refreshToken) {
        try {
          const v2Url = await getV2RootUrl();
          const refreshRes = await axios.post(`${v2Url}/auth/refresh`, { refreshToken });
          if (refreshRes.data?.accessToken) {
            await AsyncStorage.setItem('token', refreshRes.data.accessToken);
            originalRequest.headers.Authorization = `Bearer ${refreshRes.data.accessToken}`;
            return api(originalRequest);
          }
        } catch {}
      }
    }
    if (!error.response && originalRequest && !originalRequest._retried) {
      originalRequest._retried = true;
      const fallbackUrl =
        originalRequest.baseURL === RENDER_API_URL
          ? `http://${ACTIVE_WIFI_IP}:5000/api`
          : RENDER_API_URL;
      if (originalRequest.baseURL !== fallbackUrl) {
        originalRequest.baseURL = fallbackUrl;
        api.defaults.baseURL = fallbackUrl;
        await AsyncStorage.setItem('server_url', fallbackUrl);
        return api(originalRequest);
      }
    }
    return Promise.reject(error);
  }
);

apiV2.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    if (error.response?.status === 401 && originalRequest && !originalRequest._refreshTried) {
      originalRequest._refreshTried = true;
      const refreshToken = await AsyncStorage.getItem('refresh_token');
      if (refreshToken) {
        try {
          const v2Url = await getV2RootUrl();
          const refreshRes = await axios.post(`${v2Url}/auth/refresh`, { refreshToken });
          if (refreshRes.data?.accessToken) {
            await AsyncStorage.setItem('token', refreshRes.data.accessToken);
            originalRequest.headers.Authorization = `Bearer ${refreshRes.data.accessToken}`;
            return apiV2(originalRequest);
          }
        } catch {}
      }
    }
    return Promise.reject(error);
  }
);

export const updateApiUrl = async (newUrl) => {
  const formatted = newUrl.trim().replace(/\/+$/, '');
  const finalUrl = formatted.endsWith('/api') ? formatted : `${formatted}/api`;
  await AsyncStorage.setItem('server_url', finalUrl);
  api.defaults.baseURL = finalUrl;
  const v2Url = `${finalUrl.replace(/\/api\/?$/, '')}/api/v2`;
  apiV2.defaults.baseURL = v2Url;
  anonApiV2.defaults.baseURL = v2Url;
  return finalUrl;
};

export const testServerHealth = async (customUrl) => {
  try {
    const target = customUrl
      ? customUrl.replace(/\/api\/?$/, '')
      : api.defaults.baseURL.replace(/\/api\/?$/, '');
    const res = await axios.get(`${target}/api/health`, { timeout: 4000 });
    if (res.data?.status === 'Operational') {
      return { success: true, message: `Connected to CampusVote Server (${res.data.app} v${res.data.version || '2.0'})` };
    }
    return { success: false, message: 'Server reached, but status was invalid.' };
  } catch (err) {
    try {
      const targetFallback = customUrl
        ? customUrl.replace(/\/api\/?$/, '')
        : api.defaults.baseURL.replace(/\/api\/?$/, '');
      const resFallback = await axios.get(`${targetFallback}/`, { timeout: 3000 });
      if (resFallback.data?.status === 'Operational') {
        return { success: true, message: `Connected to CampusVote Server (${resFallback.data.app})` };
      }
    } catch {}
    return { success: false, message: err.message || 'Cannot reach server at this address.' };
  }
};

export default api;
