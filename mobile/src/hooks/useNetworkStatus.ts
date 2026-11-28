import { useEffect, useState } from 'react';
import NetInfo from '@react-native-community/netinfo';

export type NetworkStatus = {
  /** true si hay interfaz de red usable */
  online: boolean;
  /** true mientras aún no llegó el primer estado de NetInfo */
  loading: boolean;
};

export function useNetworkStatus(): NetworkStatus {
  const [online, setOnline] = useState(true);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener(state => {
      const connected =
        state.isConnected === true && state.isInternetReachable !== false;
      setOnline(connected);
      setLoading(false);
    });

    // Estado inicial
    void NetInfo.fetch().then(state => {
      const connected =
        state.isConnected === true && state.isInternetReachable !== false;
      setOnline(connected);
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  return { online, loading };
}