import React, { useCallback, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View, Vibration } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';
import { PrimaryButton } from '../components/PrimaryButton';
import { colors, spacing, typography } from '../constants/theme';
import { useSession } from '../context/SessionContext';
import { ApiError, mensajeDeError } from '../services/api';
import { activarEmergencia, obtenerEmergenciaActiva, obtenerSalonesDocente } from '../services/emergencias';
import type { EmergenciaResponse } from '../services/emergencias';
import type { RootStackParamList } from '../navigation/AppNavigator';
import {
  saveEmergenciaActiva,
  loadEmergenciaActiva,
  clearEmergenciaActiva,
} from '../services/emergenciaCache';
import { saveSalonesDocente } from '../services/salonCache';
import { useNetworkStatus } from '../hooks/useNetworkStatus';

type Props = NativeStackScreenProps<RootStackParamList, 'Home'>;

type TipoEmergenciaUi = 'SISMO' | 'INCENDIO' | 'INTRUSO';

const TIPOS: { id: TipoEmergenciaUi; label: string }[] = [
  { id: 'SISMO', label: 'Sismo' },
  { id: 'INCENDIO', label: 'Incendio' },
  { id: 'INTRUSO', label: 'Intruso' },
];

export function HomeScreen({ navigation }: Props) {
  const { nombre, rol, token, id, clearSession } = useSession();
  const { online, loading: networkLoading } = useNetworkStatus();
  const [emergenciaActiva, setEmergenciaActiva] = useState<EmergenciaResponse | null>(null);
  const [checkingEmergency, setCheckingEmergency] = useState(true);
  const [activating, setActivating] = useState(false);
  const [tipoSeleccionado, setTipoSeleccionado] = useState<TipoEmergenciaUi>('SISMO');

  useFocusEffect(
    useCallback(() => {
      if ((rol !== 'DOCENTE' && rol !== 'DIRECTOR') || !token || id === null) {
        setCheckingEmergency(false);
        setEmergenciaActiva(null);
        return;
      }

      let mounted = true;
      setCheckingEmergency(true);

      if (networkLoading) {
        return () => {
          mounted = false;
        };
      }

      const loadEmergency = async () => {
        try {
          if (!online) {
            setEmergenciaActiva(await loadEmergenciaActiva());
            return;
          }

          const emergencia = await obtenerEmergenciaActiva(token);
          await saveEmergenciaActiva(emergencia);

          if (rol === 'DOCENTE') {
            try {
              const salones = await obtenerSalonesDocente(token, emergencia.id);
              await saveSalonesDocente(id, emergencia.id, salones);
            } catch (error) {
              if (!(error instanceof ApiError && error.status === 0)) {
                Alert.alert('No se pudieron guardar tus salones', mensajeDeError(error));
              }
            }
          }

          if (!mounted) return;
          setEmergenciaActiva(emergencia);
        } catch (error) {
          if (!mounted) return;

          if (error instanceof ApiError && error.status === 404) {
            await clearEmergenciaActiva();
            setEmergenciaActiva(null);
            return;
          }

          const cached = await loadEmergenciaActiva();
          setEmergenciaActiva(cached);
          if (error instanceof ApiError && error.status === 0) {
            return;
          }
          Alert.alert(
            'No se pudo consultar la emergencia activa',
            mensajeDeError(error)
          );
        } finally {
          if (mounted) setCheckingEmergency(false);
        }
      };

      void loadEmergency();

      return () => {
        mounted = false;
      };
    }, [id, networkLoading, online, rol, token])
  );

  function solicitarConfirmacion() {
    Alert.alert(
      'Confirmar emergencia',
      `¿Deseas activar el protocolo de ${tipoSeleccionado} en tu colegio?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Confirmar', style: 'destructive', onPress: confirmarActivacion },
      ]
    );
  }

  async function confirmarActivacion() {
    if (!online) {
      Alert.alert(
        'Sin conexión',
        'No se puede activar una emergencia sin comunicación con el servidor.'
      );
      return;
    }

    if (!token) {
      Alert.alert('Sesión requerida', 'Inicia sesión nuevamente para activar una emergencia.');
      return;
    }

    if (activating) {
      return;
    }

    try {
      Vibration.vibrate(40);
    } catch {
      // sin vibración en este dispositivo
    }

    setActivating(true);
    try {
      const emergencia = await activarEmergencia(token, tipoSeleccionado);
      if (id !== null) {
        await saveEmergenciaActiva(emergencia);
      }
      if (rol === 'DIRECTOR') {
        navigation.navigate('DirectorEmergencia', { emergenciaId: emergencia.id });
      } else {
        navigation.navigate('ActivarEmergencia', { emergencia });
      }
    } catch (error) {
      Alert.alert('No se pudo activar la emergencia', mensajeDeError(error));
    } finally {
      setActivating(false);
    }
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Inicio</Text>
      <Text style={styles.subtitle}>
        {nombre} · {rol}
      </Text>

      {(rol === 'DIRECTOR' || rol === 'DOCENTE') && (
        <View style={styles.emergencySection}>
          {emergenciaActiva && rol === 'DIRECTOR' ? (
            <PrimaryButton
              title="MONITOREAR EMERGENCIA ACTIVA"
              onPress={() =>
                navigation.navigate('DirectorEmergencia', {
                  emergenciaId: emergenciaActiva.id,
                })
              }
              variant="danger"
              style={styles.emergencyButton}
            />
          ) : emergenciaActiva && rol === 'DOCENTE' ? (
            <PrimaryButton
              title="ABRIR EMERGENCIA ACTIVA"
              onPress={() =>
                navigation.navigate('ActivarEmergencia', { emergencia: emergenciaActiva })
              }
              variant="danger"
              style={styles.emergencyButton}
            />
          ) : checkingEmergency ? (
            <Text style={styles.safetyNote}>Buscando una emergencia activa...</Text>
          ) : !online ? (
            <Text style={styles.safetyNote}>
              No hay una emergencia guardada en este dispositivo. Conéctate para cargar los datos
              del colegio.
            </Text>
          ) : (
            <>
              <Text style={styles.sectionTitle}>Tipo de emergencia</Text>
              {TIPOS.map(opcion => (
                <Pressable
                  key={opcion.id}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: tipoSeleccionado === opcion.id }}
                  accessibilityLabel={opcion.label}
                  onPress={() => setTipoSeleccionado(opcion.id)}
                  disabled={activating}
                  style={({ pressed }) => [
                    styles.typeOption,
                    tipoSeleccionado === opcion.id && styles.typeOptionActive,
                    pressed && styles.typeOptionPressed,
                  ]}
                >
                  <Text style={styles.radio}>
                    {tipoSeleccionado === opcion.id ? '●' : '○'}
                  </Text>
                  <Text style={styles.typeName}>{opcion.label}</Text>
                </Pressable>
              ))}

              <PrimaryButton
                title="🚨  ACTIVAR EMERGENCIA"
                onPress={solicitarConfirmacion}
                loading={activating}
                variant="danger"
                style={styles.emergencyButton}
              />
              <Text style={styles.safetyNote}>
                Se te pedirá confirmar antes de enviar la alerta.
              </Text>
            </>
          )}
          {!online && emergenciaActiva && (
            <Text style={styles.safetyNote}>
              Mostrando la última emergencia sincronizada; la información podría estar
              desactualizada.
            </Text>
          )}
        </View>
      )}

      <PrimaryButton title="Cerrar sesión" variant="danger" onPress={() => clearSession()} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    padding: spacing.lg,
    justifyContent: 'center',
  },
  title: {
    fontSize: typography.title,
    fontWeight: '800',
    color: colors.text,
    marginBottom: spacing.xs,
  },
  subtitle: {
    fontSize: typography.body,
    color: colors.textMuted,
    marginBottom: spacing.xl,
  },
  emergencySection: {
    marginBottom: spacing.xl,
  },
  sectionTitle: {
    fontSize: typography.sizes.md,
    fontWeight: typography.weights.bold,
    color: colors.text,
    marginBottom: spacing.sm,
  },
  typeOption: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.surface,
    marginBottom: spacing.sm,
  },
  typeOptionActive: {
    borderColor: colors.primary,
    backgroundColor: '#EAF2F8',
  },
  typeOptionPressed: {
    opacity: 0.8,
  },
  radio: {
    color: colors.danger,
    fontSize: typography.sizes.lg,
    marginRight: spacing.md,
  },
  typeName: {
    flex: 1,
    color: colors.text,
    fontSize: typography.sizes.md,
    fontWeight: typography.weights.bold,
  },
  emergencyButton: {
    height: 76,
    marginTop: spacing.sm,
  },
  safetyNote: {
    marginTop: spacing.sm,
    color: colors.textMuted,
    fontSize: typography.sizes.sm,
    textAlign: 'center',
  },
});