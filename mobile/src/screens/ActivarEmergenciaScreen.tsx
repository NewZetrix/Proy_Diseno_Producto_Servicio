import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, ActivityIndicator, ScrollView, View, Text, StyleSheet } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';
import { colors, spacing, typography } from '../constants/theme';
import type { RootStackParamList } from '../navigation/AppNavigator';
import { useSession } from '../context/SessionContext';
import { ApiError, mensajeDeError } from '../services/api';
import { obtenerSalonesDocente } from '../services/emergencias';
import type { SalonDocenteResponse } from '../services/emergencias';
import { DocenteEmergenciaScreen } from './DocenteEmergenciaScreen';
import { PrimaryButton } from '../components/PrimaryButton';
import { useLecturaEnVoz } from '../hooks/useLecturaEnVoz';
import {
  instruccionesLocales,
  normalizarPasos,
  obtenerInstruccionesProtocolo,
} from '../services/protocolo';
import type { PasoProtocolo } from '../services/protocolo';
import { loadSalonesDocente, saveSalonesDocente } from '../services/salonCache';
import { getQueue, subscribeOfflineQueue } from '../services/offlineQueue';
import { useNetworkStatus } from '../hooks/useNetworkStatus';

type Props = NativeStackScreenProps<RootStackParamList, 'ActivarEmergencia'>;

export function ActivarEmergenciaScreen({ route, navigation }: Props) {
  const { emergencia } = route.params;
  const { rol, token, id } = useSession();
  const { online, loading: networkLoading } = useNetworkStatus();
  const [salones, setSalones] = useState<SalonDocenteResponse[]>([]);
  const [salonesDisponibles, setSalonesDisponibles] = useState(false);
  const [salonesPendientes, setSalonesPendientes] = useState<Set<number>>(new Set());
  const [queueRevision, setQueueRevision] = useState(0);
  const queueRevisionRef = useRef(0);
  const [loadingSalones, setLoadingSalones] = useState(false);
  const { leyendo, error: errorVoz, alternar } = useLecturaEnVoz();
  const [pasos, setPasos] = useState<PasoProtocolo[]>(() => {
    const iniciales = normalizarPasos(emergencia.instrucciones);
    return iniciales.length > 0 ? iniciales : instruccionesLocales(emergencia.tipo);
  });

  useEffect(() => {
    queueRevisionRef.current = queueRevision;
  }, [queueRevision]);

  useEffect(() => {
    return subscribeOfflineQueue(() => {
      setQueueRevision(revision => revision + 1);
    });
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (rol !== 'DOCENTE' || !token || id === null || networkLoading) {
        return;
      }

      let mounted = true;
      const requestRevision = queueRevision;
      setLoadingSalones(true);

      const applySalones = async (datos: SalonDocenteResponse[]) => {
        const queue = await getQueue();
        const pending = new Set(
          queue
            .filter(
              action =>
                (action.userId === id || action.userId === undefined) &&
                action.emergenciaId === emergencia.id
            )
            .map(action => action.salonId)
        );
        if (mounted && requestRevision === queueRevisionRef.current) {
          setSalones(datos);
          setSalonesDisponibles(true);
          setSalonesPendientes(pending);
        }
      };

      const loadSalones = async () => {
        try {
          if (!online) {
            const cached = await loadSalonesDocente(id, emergencia.id);
            if (cached) {
              await applySalones(cached);
            } else if (mounted && requestRevision === queueRevisionRef.current) {
              setSalones([]);
              setSalonesDisponibles(false);
            }
            return;
          }

          const datos = await obtenerSalonesDocente(token, emergencia.id);
          await saveSalonesDocente(id, emergencia.id, datos);
          await applySalones(datos);
        } catch (error) {
          if (error instanceof ApiError && error.status === 0) {
            const cached = await loadSalonesDocente(id, emergencia.id);
            if (cached) {
              await applySalones(cached);
            } else if (mounted && requestRevision === queueRevisionRef.current) {
              setSalones([]);
              setSalonesDisponibles(false);
            }
          } else {
            Alert.alert('No se pudieron cargar tus salones', mensajeDeError(error));
          }
        } finally {
          if (mounted && requestRevision === queueRevisionRef.current) {
            setLoadingSalones(false);
          }
        }
      };

      void loadSalones();

      return () => {
        mounted = false;
      };
    }, [emergencia.id, id, networkLoading, online, queueRevision, rol, token])
  );

  useFocusEffect(
    useCallback(() => {
      if (!token) {
        return;
      }

      let mounted = true;
      obtenerInstruccionesProtocolo(emergencia.tipo, token).then(datos => {
        if (mounted && datos.length > 0) {
          setPasos(datos);
        }
      });

      return () => {
        mounted = false;
      };
    }, [emergencia.tipo, token])
  );

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.statusBadge}>
          <Text style={styles.statusText}>EMERGENCIA ACTIVA</Text>
        </View>
        <Text style={styles.title}>Protocolo activo</Text>
        <Text style={styles.subtitle}>
          {emergencia.tipo} · Sigue estas instrucciones:
        </Text>
        {!online && (
          <Text style={styles.offlineNote}>
            Mostrando datos guardados en este dispositivo; podrían estar desactualizados.
          </Text>
        )}

        <PrimaryButton
          title={leyendo ? '■  Detener lectura' : '🔊  Escuchar instrucciones'}
          variant={leyendo ? 'danger' : 'secondary'}
          onPress={() => alternar(pasos.map(p => p.descripcion))}
          style={styles.voiceButton}
        />
                <PrimaryButton
          title="Chat operativo"
          variant="secondary"
          onPress={() =>
            navigation.navigate('ChatOperativo', { emergenciaId: emergencia.id })
          }
          style={styles.voiceButton}
        />
        {errorVoz && (
          <Text style={styles.voiceError}>
            No se pudo reproducir la voz en este dispositivo. Lee los pasos en pantalla.
          </Text>
        )}

        <View style={styles.instructions}>
          {pasos.map(item => (
            <View key={`${emergencia.id}-${item.paso}`} style={styles.instructionRow}>
              <Text style={styles.instructionNumber}>{item.paso}</Text>
              <Text style={styles.instructionText}>{item.descripcion}</Text>
            </View>
          ))}
        </View>
      </ScrollView>

      {rol === 'DOCENTE' && (
        <View style={styles.teacherFooter}>
          <ScrollView
            style={styles.teacherScroll}
            contentContainerStyle={styles.teacherSection}
          >
            {loadingSalones ? (
              <ActivityIndicator size="large" color={colors.primary} />
            ) : salonesDisponibles && salones.length > 0 ? (
              salones.map(salon => (
                <DocenteEmergenciaScreen
                  key={[
                    emergencia.id,
                    salon.salonId,
                    salon.estado,
                    salonesPendientes.has(salon.salonId),
                  ].join('-')}
                  emergenciaId={emergencia.id}
                  salonId={salon.salonId}
                  nombreSalon={salon.nombreSalon}
                  estadoInicial={salon.estado}
                  pendienteSyncInicial={salonesPendientes.has(salon.salonId)}
                  embedded
                />
              ))
            ) : salonesDisponibles ? (
              <Text style={styles.noSalonText}>
                No hay salones asignados a tu usuario en esta emergencia.
              </Text>
            ) : (
              <Text style={styles.noSalonText}>
                No hay salones guardados en este dispositivo. Conéctate para cargar tus salones.
              </Text>
            )}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#FFF5F5',
  },
  container: {
    flexGrow: 1,
    padding: spacing.lg,
    paddingBottom: spacing.xl,
    backgroundColor: '#FFF5F5',
  },
  statusBadge: {
    alignSelf: 'center',
    backgroundColor: colors.danger,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: 20,
    marginBottom: spacing.lg,
  },
  statusText: {
    color: colors.surface,
    fontSize: typography.sizes.sm,
    fontWeight: typography.weights.bold,
  },
  title: {
    fontSize: typography.sizes.xl,
    fontWeight: typography.weights.bold,
    color: colors.danger,
    textAlign: 'center',
    marginBottom: spacing.sm,
  },
  subtitle: {
    fontSize: typography.sizes.md,
    color: '#666',
    textAlign: 'center',
    marginBottom: spacing.md,
  },
  offlineNote: {
    color: colors.warning,
    fontSize: typography.sizes.sm,
    fontWeight: typography.weights.bold,
    textAlign: 'center',
    marginBottom: spacing.md,
  },
  voiceButton: {
    height: 60,
    marginBottom: spacing.md,
  },
  voiceError: {
    color: colors.danger,
    fontSize: typography.sizes.sm,
    textAlign: 'center',
    marginBottom: spacing.md,
  },
  instructions: {
    gap: spacing.md,
  },
  teacherFooter: {
    backgroundColor: colors.surface,
    borderTopWidth: 2,
    borderTopColor: colors.danger,
    padding: spacing.md,
    elevation: 8,
  },
  teacherScroll: {
    maxHeight: 280,
  },
  teacherSection: {
    gap: spacing.md,
  },
  noSalonText: {
    color: colors.textMuted,
    fontSize: typography.sizes.md,
    textAlign: 'center',
  },
  instructionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: spacing.md,
  },
  instructionNumber: {
    width: 40,
    height: 40,
    borderRadius: 20,
    overflow: 'hidden',
    textAlign: 'center',
    textAlignVertical: 'center',
    lineHeight: 40,
    backgroundColor: colors.danger,
    color: colors.surface,
    fontSize: typography.sizes.lg,
    fontWeight: typography.weights.bold,
    marginRight: spacing.md,
  },
  instructionText: {
    flex: 1,
    color: colors.text,
    fontSize: typography.sizes.lg,
    lineHeight: 28,
  },
});