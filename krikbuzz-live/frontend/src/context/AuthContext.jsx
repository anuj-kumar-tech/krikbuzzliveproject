import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  clearStoredToken,
  fetchMeApi,
  getStoredToken,
  loginApi,
  registerUnauthorizedHandler,
  setStoredToken,
  signupApi,
} from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => getStoredToken());
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(() => Boolean(getStoredToken()));

  const logout = useCallback(() => {
    clearStoredToken();
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    registerUnauthorizedHandler(() => {
      logout();
    });
    return () => registerUnauthorizedHandler(null);
  }, [logout]);

  // Verify persisted token on startup so sessions survive page reloads safely.
  useEffect(() => {
    let active = true;
    const savedToken = getStoredToken();

    if (!savedToken) {
      setLoading(false);
      return undefined;
    }

    fetchMeApi()
      .then((data) => {
        if (active) {
          setUser(data.user);
          setToken(savedToken);
        }
      })
      .catch(() => {
        if (active) {
          logout();
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [logout]);

  const applySession = useCallback((authPayload) => {
    setStoredToken(authPayload.token);
    setToken(authPayload.token);
    setUser(authPayload.user);
    return authPayload.user;
  }, []);

  const login = useCallback(
    async ({ email, password }) => {
      const data = await loginApi({ email, password });
      return applySession(data);
    },
    [applySession]
  );

  const signup = useCallback(
    async ({ name, email, password }) => {
      const data = await signupApi({ name, email, password });
      return applySession(data);
    },
    [applySession]
  );

  const value = useMemo(
    () => ({
      user,
      token,
      loading,
      isAuthenticated: Boolean(user && token),
      isAdmin: user?.role === 'admin',
      login,
      signup,
      logout,
    }),
    [user, token, loading, login, signup, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
}
