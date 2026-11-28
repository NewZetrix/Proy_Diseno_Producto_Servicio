import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing, typography } from '../constants/theme';

type Props = {
  online: boolean;
  /** Hay ítems en cola y se está intentando enviar */
  syncing?: boolean;
  /** Cantidad pendiente (opcional, para el texto) */
  pendingCount?: number;
  /** Error o instrucción para acciones que no pudieron sincronizarse */
  message?: string;
};

export function ConnectivityBanner({
  online,
  syncing = false,
  pendingCount = 0,
  message,
}: Props) {
  const insets = useSafeAreaInsets();

  if (online && !syncing && pendingCount === 0 && !message) {
    return null;
  }

  const mensaje = !online
    ? pendingCount > 0
      ? `Sin conexión · ${pendingCount} acción(es) pendiente(s)`
      : 'Sin conexión'
    : syncing
    ? 'Sincronizando…'
    : message ?? `${pendingCount} acción(es) pendiente(s)`;

  const fondo = !online ? '#B45309' : colors.primary;

  return (
    <View
      style={[styles.banner, { backgroundColor: fondo, paddingTop: Math.max(insets.top, 6) }]}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
    >
      <Text style={styles.text}>{mensaje}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    paddingHorizontal: spacing.md,
    paddingBottom: 8,
    alignItems: 'center',
  },
  text: {
    color: '#FFFFFF',
    fontSize: typography.sizes.sm,
    fontWeight: typography.weights.bold,
  },
});