import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  View,
  Vibration,
} from 'react-native';
import { confirmarSalonASalvo } from '../services/emergencias';
import { mensajeDeError, ApiError } from '../services/api';
import { enqueueConfirmarSalon } from '../services/offlineQueue';
import { useNetworkStatus } from '../hooks/useNetworkStatus';
import { useSession } from '../context/SessionContext';
import { colors, spacing, typography } from '../constants/theme';

type Props = {
  emergenciaId: number;
  salonId: number;
  nombreSalon: string;
  estadoInicial?: 'PENDIENTE' | 'A_SALVO';
  pendienteSyncInicial?: boolean;
  embedded?: boolean;
};

export function DocenteEmergenciaScreen({
  emergenciaId,
  salonId,
  nombreSalon,
  estadoInicial = 'PENDIENTE',
  pendienteSyncInicial = false,
  embedded = false,
}: Props) {
  const { token, id } = useSession();
  const { online } = useNetworkStatus();
  const [loading, setLoading] = useState(false);
  const [estado, setEstado] = useState<'PENDIENTE' | 'A_SALVO' | 'PENDIENTE_SYNC'>(
    estadoInicial === 'A_SALVO'
      ? 'A_SALVO'
      : pendienteSyncInicial
      ? 'PENDIENTE_SYNC'
      : 'PENDIENTE'
  );
  const requestInFlight = useRef(false);
  const confirmado = estado === 'A_SALVO';
  const pendienteSync = estado === 'PENDIENTE_SYNC';

  const handleConfirmar = async () => {
    if (!token || id === null) {
      Alert.alert('Error', 'No hay una sesión activa.');
      return;
    }
    if (requestInFlight.current || confirmado) {
      return;
    }

    requestInFlight.current = true;
    setLoading(true);

    try {
      // Sin red: encolar y marcar UI local
      if (!online) {
        await enqueueConfirmarSalon(id, emergenciaId, salonId);
        setEstado('PENDIENTE_SYNC');
        try {
          Vibration.vibrate(40);
        } catch {
          /* opcional */
        }
        return;
      }

      const respuesta = await confirmarSalonASalvo(token, emergenciaId, salonId);
      if (respuesta.estado !== 'A_SALVO') {
        throw new Error('El servidor no confirmó el estado A SALVO.');
      }
      setEstado('A_SALVO');
      try {
        Vibration.vibrate(40);
      } catch {
        /* opcional */
      }
    } catch (error) {
      // Si falla por red a mitad de camino, también encolar
      if (error instanceof ApiError && (error.status === 0 || error.status === 401)) {
        try {
          await enqueueConfirmarSalon(id, emergenciaId, salonId);
          setEstado('PENDIENTE_SYNC');
        } catch (queueError) {
          Alert.alert(
            'No se guardó la confirmación',
            mensajeDeError(queueError)
          );
        }
        return;
      }
      Alert.alert('Error', mensajeDeError(error));
    } finally {
      requestInFlight.current = false;
      setLoading(false);
    }
  };

  return (
    <View style={[styles.container, embedded && styles.embeddedContainer]}>
      {!embedded && <Text style={styles.badge}>EMERGENCIA ACTIVA</Text>}
      <Text style={[styles.salonText, embedded && styles.salonTextEmbedded]}>
        Salón: {nombreSalon}
      </Text>
      {!embedded && (
        <Text style={styles.instruction}>
          Siga las rutas de evacuación. Una vez que todos sus alumnos estén en la zona segura,
          presione el botón.
        </Text>
      )}

      <View style={styles.actionArea}>
        <Pressable
          onPress={() => void handleConfirmar()}
          disabled={confirmado || pendienteSync || loading}
          accessibilityRole="button"
          accessibilityLabel={
            confirmado
              ? 'Salón a salvo, reporte enviado'
              : pendienteSync
              ? 'Confirmación pendiente de sincronizar'
              : 'Marcar salón a salvo'
          }
          accessibilityState={{ disabled: confirmado || pendienteSync || loading, busy: loading }}
          style={({ pressed }) => [
            styles.confirmButton,
            confirmado && styles.confirmButtonDone,
            pendienteSync && styles.confirmButtonPending,
            pressed && !confirmado && !pendienteSync && !loading && styles.confirmButtonPressed,
          ]}
        >
          {loading ? (
            <ActivityIndicator color="#FFFFFF" size="large" />
          ) : (
            <Text style={styles.confirmButtonText}>
              {confirmado
                ? '✓  SALÓN A SALVO'
                : pendienteSync
                ? '⏳  PENDIENTE DE SINCRONIZAR'
                : 'SALÓN A SALVO'}
            </Text>
          )}
        </Pressable>
        {confirmado && (
          <Text style={styles.successText}>
            Reporte enviado. El salón quedó registrado como A SALVO.
          </Text>
        )}
        {pendienteSync && (
          <Text style={styles.pendingText}>
            Sin conexión. Se enviará automáticamente al recuperar la red.
          </Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: spacing.lg,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FFF5F5',
  },
  embeddedContainer: {
    flex: 0,
    padding: 0,
    backgroundColor: 'transparent',
  },
  badge: {
    backgroundColor: colors.danger,
    color: '#FFF',
    fontWeight: 'bold',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: 4,
    marginBottom: spacing.md,
  },
  salonText: {
    fontSize: typography.sizes.lg,
    fontWeight: 'bold',
    color: colors.primary,
    marginBottom: spacing.sm,
  },
  salonTextEmbedded: {
    fontSize: typography.sizes.md,
  },
  instruction: {
    fontSize: typography.sizes.md,
    textAlign: 'center',
    color: '#555',
    marginBottom: spacing.md,
  },
  actionArea: {
    width: '100%',
  },
  confirmButton: {
    minHeight: 76,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    borderRadius: 12,
    backgroundColor: colors.danger,
    elevation: 4,
  },
  confirmButtonDone: {
    backgroundColor: colors.success,
  },
  confirmButtonPending: {
    backgroundColor: '#B45309',
  },
  confirmButtonPressed: {
    opacity: 0.82,
  },
  confirmButtonText: {
    color: '#FFFFFF',
    fontSize: typography.sizes.lg,
    fontWeight: typography.weights.bold,
    textAlign: 'center',
  },
  successText: {
    marginTop: spacing.md,
    textAlign: 'center',
    color: colors.success,
    fontWeight: typography.weights.bold,
    fontSize: typography.sizes.md,
  },
  pendingText: {
    marginTop: spacing.md,
    textAlign: 'center',
    color: '#B45309',
    fontWeight: typography.weights.bold,
    fontSize: typography.sizes.sm,
  },
});