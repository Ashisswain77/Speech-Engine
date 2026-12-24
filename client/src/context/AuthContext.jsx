import React, { useState, useEffect, useCallback } from 'react';
import { authService } from '../services/api';

import { AuthContext } from './useAuth';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    (async () => {
      try {
        const res = await authService.getCurrentUser();
        if (isMounted) {
          if (res?.success && res?.data) {
            setUser(res.data);
          } else {
            setUser(null);
          }
        }
      } catch {
        if (isMounted) {
          setUser(null);
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    })();

    return () => {
      isMounted = false;
    };
  }, []);

  const login = useCallback(async ({ email, password }) => {
    const res = await authService.login({ email, password });
    if (res?.success && res?.data) {
      setUser(res.data);
      return res.data;
    }
    throw new Error(res?.message || 'Login failed.');
  }, []);

  const register = useCallback(async ({ name, email, password }) => {
    const res = await authService.register({ name, email, password });
    if (res?.success && res?.data) {
      setUser(res.data);
      return res.data;
    }
    throw new Error(res?.message || 'Registration failed.');
  }, []);

  const logout = useCallback(async () => {
    const res = await authService.logout();
    if (!res?.success) throw new Error('Logout failed.');
    setUser(null);
  }, []);

  const value = {
    user,
    isAuthenticated: Boolean(user),
    isLoading,
    login,
    register,
    logout,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}
