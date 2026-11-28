import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { View, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SessionProvider, useSession } from './src/context/SessionContext';
import { AppNavigator } from './src/navigation/AppNavigator';
import { ConnectivityBanner } from './src/components/ConnectivityBanner';
import { useNetworkStatus } from './src/hooks/useNetworkStatus';
import { processQueue } from './src/services/offlineSync';
import { queueLength, subscribeOfflineQueue } from './src/services/offlineQueue';

function AppShell() {
  const { id, token } = useSession();
  const { online, loading } = useNetworkStatus();
  const [syncing, setSyncing] = useState(false);
  const [pending, setPending] = useState(0);
  const [syncIssue, setSyncIssue] = useState<string | undefined>();
  const syncInProgress = useRef(false);

  const refreshPending = useCallback(async () => {
    try {
      setPending(await queueLength());
    } catch (error) {
      setSyncIssue(error instanceof Error ? error.message : 'No se pudo leer la cola offline.');
    }
  }, []);

  const runSync = useCallback(async () => {
    if (!token || id === null || !online || syncInProgress.current) return;
    syncInProgress.current = true;
    setSyncing(true);
    setSyncIssue(undefined);
    try {
      const result = await processQueue(token, id);
      await refreshPending();
      if (result.discarded > 0) {
        setSyncIssue(
          `${result.discarded} confirmación(es) no se aplicaron porque la emergencia ya no está activa.`
        );
      } else if (result.stoppedReason === 'unauthorized') {
        setSyncIssue(
          'La sesión guardada venció. Cierra sesión e inicia sesión con internet para sincronizar.'
        );
      } else if (result.stoppedReason === 'forbidden') {
        setSyncIssue(result.message ?? 'No tienes permiso para sincronizar una acción pendiente.');
      } else if (result.stoppedReason === 'error') {
        setSyncIssue(result.message ?? 'No se pudieron sincronizar todas las acciones.');
      } else if (result.stoppedReason === 'offline') {
        setSyncIssue('El servidor no está disponible. Se reintentará al recuperar la conexión.');
      }
    } catch (error) {
      setSyncIssue(error instanceof Error ? error.message : 'No se pudo sincronizar la cola offline.');
    } finally {
      setSyncing(false);
      syncInProgress.current = false;
    }
  }, [id, online, refreshPending, token]);

  useEffect(() => {
    // Load the persisted queue to populate the global connectivity banner.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refreshPending();
  }, [refreshPending]);

  useEffect(() => {
    if (loading || !online || !token || id === null) {
      return;
    }

    // Retry persisted actions after startup, reconnect, or a fresh login.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void runSync();
  }, [id, loading, online, runSync, token]);

  useEffect(() => {
    const unsubscribe = subscribeOfflineQueue(() => {
      void refreshPending();
      if (online && token && id !== null) {
        void runSync();
      }
    });
    return unsubscribe;
  }, [id, online, refreshPending, runSync, token]);

  const bannerMessage =
    syncIssue ??
    (!token && pending > 0
      ? 'Inicia sesión para sincronizar las acciones pendientes.'
      : undefined);

  return (
    <View style={styles.root}>
      <ConnectivityBanner
        online={online}
        syncing={syncing}
        pendingCount={pending}
        message={bannerMessage}
      />
      <View style={styles.content}>
        <AppNavigator />
      </View>
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <StatusBar style="light" />
        <AppShell />
      </SessionProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { flex: 1 },
});