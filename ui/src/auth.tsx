// The Session, as the UI sees it. The cookie is HttpOnly, so the UI can't
// read it: it learns that a login is needed only when the API answers 401.
// See docs/adr/0002-stateless-signed-session-cookie.md.
import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
} from "react";
import axios, { AxiosError } from "axios";
import { useQueryClient } from "@tanstack/react-query";
import { isAPIURL, isSessionRouteURL, logout } from "./api";

interface Auth {
  // Whether the server has Credentials set (the AUTH_ENABLED flag).
  enabled: boolean;
  // Whether the login screen should show in place of the app.
  loginRequired: boolean;
  // Called by the login screen once the server has set the Session cookie.
  loggedIn: () => void;
  // Clears the Session cookie and shows the login screen.
  logOut: () => Promise<void>;
}

const AuthContext = createContext<Auth | null>(null);

// AuthProvider installs one axios interceptor for the whole app: any 401
// from the API, from a query or a mutation, shows the login screen. With
// auth off it installs nothing: a 401 then comes from something in front of
// asynqmon, and this server has no login route.
export function AuthProvider({ children }: { children: ReactNode }) {
  const enabled = window.AUTH_ENABLED;
  const [loginRequired, setLoginRequired] = useState(false);
  const client = useQueryClient();

  // A layout effect, not useEffect: axios takes the interceptors when a
  // request starts, and the screens start their first fetches in their own
  // (passive) effects, which run before this provider's passive effects.
  // Layout effects all run before any of those.
  useLayoutEffect(() => {
    if (!enabled) return;
    const id = axios.interceptors.response.use(undefined, (error) => {
      if (
        error instanceof AxiosError &&
        error.response?.status === 401 &&
        isAPIURL(error.config?.url) &&
        !isSessionRouteURL(error.config?.url)
      ) {
        setLoginRequired(true);
      }
      return Promise.reject(error);
    });
    return () => axios.interceptors.response.eject(id);
  }, [enabled]);

  const loggedIn = useCallback(() => {
    // Drop the 401s and any data from before the login, so each screen
    // starts as on a first load (skeleton, then data) when it mounts again.
    // No screen is mounted now, so this fetches nothing by itself.
    client.resetQueries();
    setLoginRequired(false);
  }, [client]);

  const logOut = useCallback(async () => {
    await logout();
    // Unmount the screens first, so nothing refetches what is cleared.
    setLoginRequired(true);
    client.clear();
  }, [client]);

  const value = useMemo(
    () => ({ enabled, loginRequired, loggedIn, logOut }),
    [enabled, loginRequired, loggedIn, logOut]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): Auth {
  const auth = useContext(AuthContext);
  if (auth === null) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return auth;
}
