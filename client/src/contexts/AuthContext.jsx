import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import toast from 'react-hot-toast';
import { authAPI } from '../utils/api';
import { hasSession, onSessionEnded } from '../utils/session';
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
  const userRef = useRef(null);
  useEffect(() => {
    userRef.current = user;
  }, [user]);

  // Check if user is logged in on app start. The sign-in itself is in httpOnly
  // cookies; the app only knows whether one exists.
  useEffect(() => {
    // Sign-in used to be a token in localStorage; drop any left over.
    try {
      localStorage.removeItem('token');
    } catch {
      // storage blocked
    }
    const checkAuth = async () => {
      if (hasSession()) {
        try {
          const response = await authAPI.getMe();
          setUser(response.data);
        } catch {
          // signed out or offline: stay anonymous
        }
      }
      setLoading(false);
    };

    checkAuth();
  }, []);

  // The session ended elsewhere (signed out in another tab, or it expired).
  useEffect(() => onSessionEnded(() => {
    if (!userRef.current) return;
    queryClient.clear();
    setUser(null);
    toast.error(t('auth.sessionExpired'));
  }), [queryClient, t]);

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
      const { user: userData } = response.data;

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
      const { user: newUser } = response.data;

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

  const logout = async () => {
    try {
      await authAPI.logout();
    } catch {
      // offline: the cookies expire on their own
    }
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
