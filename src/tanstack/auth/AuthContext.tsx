import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import { authService } from '../services/authServices';
import { AccountRole } from '../services/authServices';

const AUTH_TOKEN_KEY = 'auth_token';
const AUTH_ROLE_KEY = 'auth_role';
const AUTH_USER_KEY = 'auth_user';

type AuthContextValue = {
  token: string | null;
  role: AccountRole;
  user: Record<string, unknown> | null;
  isReady: boolean;
  setToken: (
    token: string | null,
    role?: AccountRole,
    user?: Record<string, unknown> | null,
    persist?: boolean,
  ) => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, updateToken] = useState<string | null>(null);
  const [role, updateRole] = useState<AccountRole>(null);
  const [user, updateUser] = useState<Record<string, unknown> | null>(null);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    let isMounted = true;
    Promise.all([
      AsyncStorage.getItem(AUTH_TOKEN_KEY),
      AsyncStorage.getItem(AUTH_ROLE_KEY),
      AsyncStorage.getItem(AUTH_USER_KEY),
    ])
      .then(([savedToken, savedRole, savedUser]) => {
        if (isMounted) {
          updateToken(savedToken);
          updateRole(
            savedRole === 'admin' ||
              savedRole === 'donor' ||
              savedRole === 'volunteer'
              ? savedRole
              : null,
          );
          try {
            updateUser(savedUser ? JSON.parse(savedUser) : null);
          } catch {
            updateUser(null);
          }
          setIsReady(true);
        }
      })
      .catch(error => {
        console.error('Unable to restore the saved authentication token.', error);
        if (isMounted) {
          setIsReady(true);
        }
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const setToken = useCallback(async (
    nextToken: string | null,
    nextRole?: AccountRole,
    nextUser?: Record<string, unknown> | null,
    persist = true,
  ) => {
    if (nextToken) {
      if (!persist) {
        updateToken(nextToken);
        if (nextRole !== undefined) {
          updateRole(nextRole);
        }
        if (nextUser !== undefined) {
          updateUser(nextUser);
        }
        await Promise.all([
          AsyncStorage.removeItem(AUTH_TOKEN_KEY),
          AsyncStorage.removeItem(AUTH_ROLE_KEY),
          AsyncStorage.removeItem(AUTH_USER_KEY),
        ]);
        return;
      }
      const writes: Promise<void>[] = [
        AsyncStorage.setItem(AUTH_TOKEN_KEY, nextToken),
      ];
      if (nextRole !== undefined) {
        writes.push(
          nextRole
            ? AsyncStorage.setItem(AUTH_ROLE_KEY, nextRole)
            : AsyncStorage.removeItem(AUTH_ROLE_KEY),
        );
      }
      if (nextUser !== undefined) {
        writes.push(
          nextUser
            ? AsyncStorage.setItem(AUTH_USER_KEY, JSON.stringify(nextUser))
            : AsyncStorage.removeItem(AUTH_USER_KEY),
        );
      }
      await Promise.all(writes);
      updateToken(nextToken);
      if (nextRole !== undefined) {
        updateRole(nextRole);
      }
      if (nextUser !== undefined) {
        updateUser(nextUser);
      }
    } else {
      updateToken(null);
      updateRole(null);
      updateUser(null);
      await Promise.all([
        AsyncStorage.removeItem(AUTH_TOKEN_KEY),
        AsyncStorage.removeItem(AUTH_ROLE_KEY),
        AsyncStorage.removeItem(AUTH_USER_KEY),
      ]);
    }
  }, []);

  const logout = useCallback(async () => {
    let backendError: unknown;
    try {
      await authService.logout(token ?? undefined);
    } catch (error) {
      backendError = error;
    }

    try {
      await setToken(null);
    } catch (error) {
      if (backendError) {
        console.error(
          'Unable to clear the local authentication session.',
          error,
        );
      }
      throw error;
    }

    if (backendError) {
      throw backendError;
    }
  }, [setToken, token]);

  return (
    <AuthContext.Provider
      value={{ token, role, user, isReady, setToken, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }

  return context;
}
