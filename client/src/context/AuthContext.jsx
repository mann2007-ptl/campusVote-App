import React, { createContext, useContext, useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiV2 } from '../services/api';
import { enrollDevicePasskey, getStoredDevicePasskeyInfo } from '../utils/devicePasskey';

const AuthContext = createContext({});

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    checkSavedAuth();
  }, []);

  const syncDeviceKeyIfNeeded = async (authUser) => {
    if (!authUser || authUser.hasDevicePasskey) return authUser;
    try {
      const existing = await getStoredDevicePasskeyInfo();
      const keyBundle = existing.hasPrivateKey && existing.devicePublicKey
        ? existing
        : await enrollDevicePasskey();
      const res = await apiV2.post('/auth/enroll-device-key', {
        devicePublicKey: keyBundle.devicePublicKey,
        deviceAttestationLevel: keyBundle.deviceAttestationLevel,
        dpdpConsentGiven: true,
        purgeLegacyBiometric: true,
      });
      if (res.data?.success && res.data.user) {
        return res.data.user;
      }
    } catch {}
    return authUser;
  };

  const checkSavedAuth = async () => {
    try {
      const savedToken = await AsyncStorage.getItem('token');
      if (savedToken) {
        setToken(savedToken);
        const res = await apiV2.get('/auth/me');
        if (res.data?.success) {
          setUser(res.data.user);
        }
      }
    } catch {
      await AsyncStorage.removeItem('token');
      await AsyncStorage.removeItem('refresh_token');
      setToken(null);
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  };

  const login = async (email, password) => {
    try {
      const res = await apiV2.post('/auth/login', { email, password });
      if (res.data?.success) {
        const authToken = res.data.accessToken || res.data.token;
        await AsyncStorage.setItem('token', authToken);
        if (res.data.refreshToken) {
          await AsyncStorage.setItem('refresh_token', res.data.refreshToken);
        }
        setToken(authToken);
        const syncedUser = await syncDeviceKeyIfNeeded(res.data.user);
        setUser(syncedUser);
        return { success: true };
      }
      return { success: false, message: res.data?.message || 'Login failed.' };
    } catch (err) {
      return { success: false, message: err.response?.data?.message || err.message || 'Login failed.' };
    }
  };

  const register = async (data) => {
    try {
      const res = await apiV2.post('/auth/register', data);
      if (res.data?.success) {
        const authToken = res.data.accessToken || res.data.token;
        await AsyncStorage.setItem('token', authToken);
        if (res.data.refreshToken) {
          await AsyncStorage.setItem('refresh_token', res.data.refreshToken);
        }
        setToken(authToken);
        setUser(res.data.user);
        return { success: true };
      }
      return { success: false, message: res.data?.message || 'Registration failed.' };
    } catch (err) {
      return { success: false, message: err.response?.data?.message || err.message || 'Registration failed.' };
    }
  };

  const logout = async () => {
    try {
      await apiV2.post('/auth/logout-all');
    } catch {}
    await AsyncStorage.removeItem('token');
    await AsyncStorage.removeItem('refresh_token');
    setToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, token, isLoading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
