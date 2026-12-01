import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import * as SecureStore from 'expo-secure-store';
import {
  getBiometricCapability,
  isBiometricEnabled,
  setBiometricEnabled as persistBiometricEnabled,
} from '../services/biometricAuth';

export type Rol = 'DIRECTOR' | 'DOCENTE' | 'PADRE' | null;

export type Session = {
  token: string | null;
  rol: Rol;
  nombre: string | null;
  id: number | null;
};

type SessionContextValue = Session & {
  setSession: (session: Session) => Promise<void>;
  clearSession: () => Promise<void>;
  unlockSession: () => void;
  isAuthenticated: boolean;
  isLoading: boolean;
  isLocked: boolean;
  biometricEnabled: boolean;
  biometricAvailable: boolean;
  biometricLabel: string;
  enableBiometric: () => Promise<void>;
  disableBiometric: () => Promise<void>;
};

const STORAGE_KEY = 'safeschool_session';

const initialSession: Session = {
  token: null,
  rol: null,
  nombre: null,
  id: null,
};

const SessionContext = createContext<SessionContextValue | undefined>(undefined);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [session, setSessionState] = useState<Session>(initialSession);
  const [isLoading, setIsLoading] = useState(true);
  const [isLocked, setIsLocked] = useState(false);
  const [biometricEnabled, setBiometricEnabledState] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricLabel, setBiometricLabel] = useState('biometría');

  useEffect(() => {
    (async () => {
      try {
        const [raw, bioEnabled, capability] = await Promise.all([
          SecureStore.getItemAsync(STORAGE_KEY),
          isBiometricEnabled(),
          getBiometricCapability(),
        ]);

        setBiometricEnabledState(bioEnabled);
        setBiometricAvailable(capability.available);
        setBiometricLabel(capability.label);

        if (raw) {
          const parsed = JSON.parse(raw) as Session;
          setSessionState(parsed);
          if (bioEnabled && capability.available && parsed.token) {
            setIsLocked(true);
          }
        }
      } catch {
        // sin sesión
      } finally {
        setIsLoading(false);
      }
    })();
  }, []);

  const setSession = useCallback(async (next: Session) => {
    setSessionState(next);
    setIsLocked(false);
    await SecureStore.setItemAsync(STORAGE_KEY, JSON.stringify(next));
  }, []);

  const clearSession = useCallback(async () => {
    setSessionState(initialSession);
    setIsLocked(false);
    await SecureStore.deleteItemAsync(STORAGE_KEY);
  }, []);

  const unlockSession = useCallback(() => {
    setIsLocked(false);
  }, []);

  const enableBiometric = useCallback(async () => {
    await persistBiometricEnabled(true);
    setBiometricEnabledState(true);
  }, []);

  const disableBiometric = useCallback(async () => {
    await persistBiometricEnabled(false);
    setBiometricEnabledState(false);
  }, []);

  const value = useMemo<SessionContextValue>(
    () => ({
      ...session,
      setSession,
      clearSession,
      unlockSession,
      isAuthenticated: Boolean(session.token) && !isLocked,
      isLoading,
      isLocked,
      biometricEnabled,
      biometricAvailable,
      biometricLabel,
      enableBiometric,
      disableBiometric,
    }),
    [
      session,
      setSession,
      clearSession,
      unlockSession,
      isLoading,
      isLocked,
      biometricEnabled,
      biometricAvailable,
      biometricLabel,
      enableBiometric,
      disableBiometric,
    ]
  );

  return (
    <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
  );
}

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) {
    throw new Error('useSession debe usarse dentro de SessionProvider');
  }
  return ctx;
}