
"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { authApi, userApi } from "@/lib/api";
import {
  AUTH_FAILURE_EVENT,
  clearUserSession,
  emitAuthFailure,
  getAuthFailureKind,
  getUserToken,
  isCurrentUserToken,
  setUserToken,
  type AuthFailureKind,
  USER_TOKEN_KEY,
} from "@/lib/auth-session";
import type { User } from "@/types/models";

type AuthContextValue = {
  user: User | null;
  loading: boolean;
  sessionVersion: number;
  authNotice: AuthFailureKind | "signed-out" | null;

  signIn: (gmail: string, password: string) => Promise<void>;

  signUp: (data: {
    name: string;
    phone: string;
    age: number;
    gmail: string;
    password: string;
  }) => Promise<void>;

  completeGoogleSignIn: (accessToken: string) => Promise<void>;

  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
  dismissAuthNotice: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();

  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionVersion, setSessionVersion] = useState(0);
  const refreshInFlightRef = useRef<{
    token: string;
    promise: Promise<void>;
  } | null>(null);

  const [authNotice, setAuthNotice] = useState<
    AuthFailureKind | "signed-out" | null
  >(null);

  const clearState = useCallback(() => {
    clearUserSession();
    setUser(null);
    setSessionVersion((version) => version + 1);
  }, []);

  useEffect(() => {
    const onAuthFailure = (event: Event) => {
      const failure = (event as CustomEvent<AuthFailureKind>).detail;

      clearState();
      setAuthNotice(failure);

      router.replace(
        failure === "account-blocked"
          ? "/account-blocked"
          : "/login",
      );
    };

    window.addEventListener(AUTH_FAILURE_EVENT, onAuthFailure);

    return () => {
      window.removeEventListener(AUTH_FAILURE_EVENT, onAuthFailure);
    };
  }, [clearState, router]);

  const refresh = useCallback((): Promise<void> => {
    const token = getUserToken();

    if (!token) {
      setUser(null);
      return Promise.resolve();
    }

    if (refreshInFlightRef.current?.token === token) {
      return refreshInFlightRef.current.promise;
    }

    const promise = (async () => {
      try {
        const currentUser = await userApi.me();

        if (!isCurrentUserToken(token)) return;

        setUser((previous) => sameUser(previous, currentUser) ? previous : currentUser);
      } catch {
        // Do not let a response belonging to an older session clear a newer JWT.
        if (isCurrentUserToken(token)) clearState();
      }
    })();

    refreshInFlightRef.current = { token, promise };
    void promise.finally(() => {
      if (refreshInFlightRef.current?.promise === promise) {
        refreshInFlightRef.current = null;
      }
    });

    return promise;
  }, [clearState]);

  const activateSession = useCallback(
    async (accessToken: string) => {
      const token = accessToken.trim();
      setUserToken(token);

      try {
        const currentUser = await userApi.me();

        if (!isCurrentUserToken(token)) {
          throw new Error('Authentication session changed during sign-in');
        }

        setUser(currentUser);
        setSessionVersion((version) => version + 1);
      } catch (error) {
        if (isCurrentUserToken(token)) clearState();
        throw error;
      }
    },
    [clearState],
  );

  useEffect(() => {
    void Promise.resolve()
      .then(refresh)
      .finally(() => setLoading(false));
  }, [refresh]);

  useEffect(() => {
    const synchronizeSession = () => {
      if (!getUserToken()) {
        setUser(null);
        return;
      }

      void refresh();
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === USER_TOKEN_KEY) synchronizeSession();
    };

    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', synchronizeSession);
    window.addEventListener('pageshow', synchronizeSession);

    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', synchronizeSession);
      window.removeEventListener('pageshow', synchronizeSession);
    };
  }, [refresh]);

  const signIn = async (gmail: string, password: string) => {
    try {
      const data = await authApi.login({
        gmail,
        password,
      });

      await activateSession(data.accessToken);
      setAuthNotice(null);
    } catch (error) {
      const failure = getAuthFailureKind(error);

      if (failure === "account-blocked") {
        emitAuthFailure(failure);
      }

      throw error;
    }
  };

  const signUp = async (data: {
    name: string;
    phone: string;
    age: number;
    gmail: string;
    password: string;
  }) => {
    const result = await authApi.register(data);

    await activateSession(result.accessToken);
    setAuthNotice(null);
  };

  const completeGoogleSignIn = async (
    accessToken: string,
  ): Promise<void> => {
    if (!accessToken?.trim()) {
      throw new Error(
        "Google authentication token is missing",
      );
    }

    try {
      await activateSession(accessToken);
      setAuthNotice(null);
    } catch (error) {
      const failure = getAuthFailureKind(error);

      if (failure === "account-blocked") {
        emitAuthFailure(failure);
      }

      throw error;
    }
  };

  const signOut = async () => {
    const token = getUserToken();

    try {
      if (token) {
        await authApi.logout();
      }
    } catch {
      // Local sign-out still succeeds if the server
      // is unavailable or the token is invalid.
    } finally {
      clearState();
      setAuthNotice("signed-out");
      router.replace("/login");
    }
  };

  const dismissAuthNotice = () => {
    setAuthNotice(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        sessionVersion,
        authNotice,
        signIn,
        signUp,
        completeGoogleSignIn,
        signOut,
        refresh,
        dismissAuthNotice,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

function sameUser(first: User | null, second: User) {
  return first !== null && JSON.stringify(first) === JSON.stringify(second);
}

export function useAuth() {
  const value = useContext(AuthContext);

  if (!value) {
    throw new Error(
      "useAuth must be used inside AuthProvider",
    );
  }

  return value;
}
