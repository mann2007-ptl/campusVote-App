import React, { createContext, useContext, useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import api from '../services/api';

const AuthContext = createContext({});

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    checkSavedAuth();
  }, []);

  const checkSavedAuth = async () => {
    try {
      const savedToken = await AsyncStorage.getItem('token');
      if (savedToken) {
        setToken(savedToken);
        const res = await api.get('/auth/me');
        if (res.data?.success) {
          setUser(res.data.user);
        }
      }
    } catch {
      await AsyncStorage.removeItem('token');
      setToken(null);
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  };

  const login = async (email, password) => {
    try {
      const res = await api.post('/auth/login', { email, password });
      if (res.data?.success) {
        const authToken = res.data.token;
        const authUser = res.data.user;
        await AsyncStorage.setItem('token', authToken);
        setToken(authToken);
        setUser(authUser);
        return { success: true };
      }
      return { success: false, message: res.data?.message || 'Login failed.' };
    } catch (err) {
      return { success: false, message: err.response?.data?.message || err.message || 'Login failed.' };
    }
  };

  const register = async (data) => {
    try {
      const res = await api.post('/auth/register', data);
      if (res.data?.success) {
        const authToken = res.data.token;
        const authUser = res.data.user;
        await AsyncStorage.setItem('token', authToken);
        setToken(authToken);
        setUser(authUser);
        return { success: true };
      }
      return { success: false, message: res.data?.message || 'Registration failed.' };
    } catch (err) {
      return { success: false, message: err.response?.data?.message || err.message || 'Registration failed.' };
    }
  };

  const logout = async () => {
    await AsyncStorage.removeItem('token');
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
