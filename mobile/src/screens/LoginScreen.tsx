import React, { useEffect, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
} from 'react-native';
import { PrimaryButton } from '../components/PrimaryButton';
import { colors, radii, spacing, typography } from '../constants/theme';
import { useSession } from '../context/SessionContext';
import { login } from '../services/auth';
import { authenticateOffline, saveOfflineLogin } from '../services/offlineAuth';
import { ApiError } from '../services/api';
import { useNetworkStatus } from '../hooks/useNetworkStatus';
import {
  authenticateWithBiometrics,
  getBiometricCapability,
} from '../services/biometricAuth';

export function LoginScreen() {
  const {
    setSession,
    enableBiometric,
    biometricAvailable,
    biometricLabel,
    biometricEnabled,
  } = useSession();
  const { online } = useNetworkStatus();
  const [correo, setCorreo] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [bioLabel, setBioLabel] = useState(biometricLabel);

  useEffect(() => {
    void getBiometricCapability().then((c) => {
      if (c.label) setBioLabel(c.label);
    });
  }, []);

  async function offerBiometricEnable() {
    const capability = await getBiometricCapability();
    if (!capability.available) return;

    Alert.alert(
      'Acceso rápido',
      `¿Quieres usar ${capability.label} para reabrir SafeSchool más rápido la próxima vez? El primer acceso siempre será con correo y contraseña.`,
      [
        { text: 'Ahora no', style: 'cancel' },
        {
          text: 'Activar',
          onPress: () => {
            void (async () => {
              const ok = await authenticateWithBiometrics(
                `Confirma ${capability.label} para activar el acceso rápido`
              );
              if (ok) {
                await enableBiometric();
                Alert.alert(
                  'Listo',
                  `Acceso con ${capability.label} activado. La próxima vez podrás desbloquear la sesión guardada sin escribir la contraseña.`
                );
              }
            })();
          },
        },
      ]
    );
  }

  async function onSubmit() {
    if (!correo.trim() || !password) {
      setError('Correo y contraseña son obligatorios');
      return;
    }
    setError(null);
    setLoading(true);

    const loginOffline = async () => {
      const result = await authenticateOffline(correo, password);
      if (result.kind === 'not-found') {
        throw new Error(
          'Esta cuenta debe iniciar sesión con internet en este dispositivo antes de usar el acceso offline.'
        );
      }
      if (result.kind === 'invalid') {
        throw new Error('Correo o contraseña incorrectos.');
      }
      await setSession(result.session);
    };

    try {
      if (!online) {
        await loginOffline();
        return;
      }

      const data = await login(correo.trim(), password);
      const session = {
        token: data.token,
        rol: data.rol,
        nombre: data.nombre,
        id: data.id,
      };
      await setSession(session);
      setTimeout(() => {
        void saveOfflineLogin(correo, password, session).catch(() => {
          Alert.alert(
            'Sesión iniciada',
            'No se pudieron guardar los datos de acceso sin conexión en este dispositivo.'
          );
        });
      }, 0);

      if (biometricAvailable && !biometricEnabled) {
        setTimeout(() => {
          void offerBiometricEnable();
        }, 400);
      }
    } catch (e) {
      if (online && e instanceof ApiError && e.status === 0) {
        try {
          await loginOffline();
        } catch (offlineError) {
          setError(
            offlineError instanceof Error
              ? offlineError.message
              : 'No se pudo iniciar sesión sin conexión.'
          );
        }
      } else {
        setError(e instanceof Error ? e.message : 'No se pudo iniciar sesión');
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Text style={styles.title}>SafeSchool</Text>
      <Text style={styles.subtitle}>Inicia sesión con tu cuenta del colegio</Text>
      {!online && (
        <Text style={styles.offlineInfo}>
          Sin conexión: solo puedes ingresar con una cuenta que ya inició sesión en este
          dispositivo.
        </Text>
      )}

      <Text style={styles.label}>Correo</Text>
      <TextInput
        style={styles.input}
        autoCapitalize="none"
        keyboardType="email-address"
        value={correo}
        onChangeText={setCorreo}
        placeholder="correo@ejemplo.com"
        placeholderTextColor={colors.textMuted}
      />

      <Text style={styles.label}>Contraseña</Text>
      <TextInput
        style={styles.input}
        secureTextEntry
        value={password}
        onChangeText={setPassword}
        placeholder="••••••••"
        placeholderTextColor={colors.textMuted}
      />

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <PrimaryButton
        title="Ingresar"
        onPress={onSubmit}
        loading={loading}
        style={styles.button}
      />

      {biometricAvailable && (
        <Text style={styles.bioHint}>
          Tras el primer login podrás activar acceso rápido con {bioLabel}.
        </Text>
      )}
    </KeyboardAvoidingView>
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
  label: {
    fontSize: typography.caption,
    color: colors.textMuted,
    marginBottom: spacing.xs,
  },
  input: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    fontSize: typography.body,
    color: colors.text,
    marginBottom: spacing.md,
    minHeight: 52,
  },
  error: {
    color: colors.danger,
    marginBottom: spacing.md,
    fontSize: typography.body,
  },
  offlineInfo: {
    color: colors.warning,
    marginBottom: spacing.md,
    fontSize: typography.sizes.sm,
  },
  button: {
    marginTop: spacing.sm,
  },
  bioHint: {
    marginTop: spacing.md,
    fontSize: typography.caption,
    color: colors.textMuted,
    textAlign: 'center',
  },
});