import {createContext, useContext, useState, useEffect, useRef} from "react";
import {authAPI, isSessionRejected, SESSION_REJECTED_EVENT} from "@/api/api";
import {authStorage} from "@/utils/storage";

const AuthContext = createContext(null);

export const AuthProvider = ({children}) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(() => Boolean(authStorage.getToken()));
  const sessionCheck = useRef(null);

  useEffect(() => {
    const onSessionRejected = () => {
      setUser(null);
      setLoading(false);
    };
    window.addEventListener(SESSION_REJECTED_EVENT, onSessionRejected);
    return () => window.removeEventListener(SESSION_REJECTED_EVENT, onSessionRejected);
  }, []);

  useEffect(() => {
    const token = authStorage.getToken();
    if (!token) return;

    let active = true;
    // StrictMode can run the effect twice while the same session check is pending.
    if (sessionCheck.current?.token !== token) {
      sessionCheck.current = {token, request: authAPI.getCurrentUser()};
    }
    const request = sessionCheck.current.request;
    const restoreSession = async () => {
      try {
        const {data} = await request;
        if (active && authStorage.getToken() === token) {
          authStorage.setUser(data.user);
          setUser(data.user);
        }
      } catch (error) {
        if (
          active && authStorage.getToken() === token &&
          (isSessionRejected(error) || error.response?.status === 404)
        ) {
          authStorage.clearAuth();
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    restoreSession();
    return () => {
      active = false;
    };
  }, []);

  // OAuth callbacks have already stored their session when they set the user.
  const setUserData = (userData) => {
    setUser(userData);
    setLoading(false);
  };

  const startSession = ({data}) => {
    authStorage.setToken(data.token);
    authStorage.setUser(data.user);
    setUserData(data.user);
    return data;
  };

  const login = async (email, password) =>
    startSession(await authAPI.login({email, password}));

  const register = async (name, email, password) =>
    startSession(await authAPI.register({name, email, password}));

  const logout = () => {
    authStorage.clearAuth();
    setUserData(null);
  };

  return (
    <AuthContext.Provider
      value={{user, login, register, logout, loading, setUserData}}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return context;
};
