import React, { createContext, useContext, useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { authAPI } from '../utils/api';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';

const AuthContext = createContext();

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export const AuthProvider = ({ children }) => {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Configure axios defaults
  useEffect(() => {
    const token = localStorage.getItem('token');
    if (token) {
      authAPI.addAuthHeader(token);
    }
  }, []);

  // Check if user is logged in on app start
  useEffect(() => {
    const checkAuth = async () => {
      const token = localStorage.getItem('token');
      if (token) {
        try {
          const response = await authAPI.getMe();
          setUser(response.data);
        } catch (error) {
          if (error.response && error.response.status === 401) {
            localStorage.removeItem('token');
            authAPI.removeAuthHeader();
          }
        }
      }
      setLoading(false);
    };

    checkAuth();
  }, []);

  // Login/register return a short summary; load the full profile (bio, preferences, visibility...).
  const loadFullUser = async (fallback) => {
    try {
      const { data } = await authAPI.getMe();
      return data;
    } catch {
      return fallback;
    }
  };

  const login = async (email, password) => {
    try {
      const response = await authAPI.login({ email, password });
      const { token, user: userData } = response.data;
      
      localStorage.setItem('token', token);
      authAPI.addAuthHeader(token);
      queryClient.clear();
      setUser(await loadFullUser(userData));
      
      toast.success(t('auth.loginSuccess'));
      return { success: true };
    } catch (error) {
      const message = error.response?.data?.message || 'Login failed';
      toast.error(message);
      return { success: false, error: message };
    }
  };

  const register = async (userData) => {
    try {
      const response = await authAPI.register(userData);
      const { token, user: newUser } = response.data;
      
      localStorage.setItem('token', token);
      authAPI.addAuthHeader(token);
      queryClient.clear();
      setUser(await loadFullUser(newUser));
      
      toast.success(t('auth.registerSuccess'));
      return { success: true };
    } catch (error) {
      const message = error.response?.data?.message || 'Registration failed';
      toast.error(message);
      return { success: false, error: message };
    }
  };

  const logout = () => {
    localStorage.removeItem('token');
    authAPI.removeAuthHeader();
    queryClient.clear();
    setUser(null);
    toast.success(t('auth.logoutSuccess'));
  };

  const updateProfile = async (profileData) => {
    try {
      const response = await authAPI.updateProfile(profileData);
      setUser(response.data.user);
      toast.success(t('auth.profileUpdateSuccess'));
      return { success: true };
    } catch (error) {
      const message = error.response?.data?.message || 'Profile update failed';
      toast.error(message);
      return { success: false, error: message };
    }
  };

  const deleteAccount = async () => {
    try {
      await authAPI.deleteAccount();
      localStorage.removeItem('token');
      authAPI.removeAuthHeader();
      queryClient.clear();
      setUser(null);
      toast.success(t('auth.accountDeleteSuccess'));
      return { success: true };
    } catch (error) {
      const message = error.response?.data?.message || 'Account deletion failed';
      toast.error(message);
      return { success: false, error: message };
    }
  };

  const value = {
    user,
    login,
    register,
    logout,
    updateProfile,
    deleteAccount,
    loading
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};
