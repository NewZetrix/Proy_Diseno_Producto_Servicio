import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { PrimaryButton } from '../components/PrimaryButton';
import { colors, spacing, typography } from '../constants/theme';
import { useSession } from '../context/SessionContext';
import { authenticateWithBiometrics } from '../services/biometricAuth';

type Props = {
  onUsePassword: () => void;
};

export function BiometricUnlockScreen({ onUsePassword }: Props) {
  const { nombre, unlockSession, biometricLabel, clearSession } = useSession();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const tryBiometric = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const ok = await authenticateWithBiometrics(
        `Desbloquea SafeSchool con ${biometricLabel}`
      );
      if (ok) {
        unlockSession();
      } else {
        setError('No se pudo verificar. Puedes usar tu contraseña.');
      }
    } catch {
      setError('Error al usar biometría. Usa tu contraseña.');
    } finally {
      setLoading(false);
    }
  }, [biometricLabel, unlockSession]);

  useEffect(() => {
    void tryBiometric();
  }, [tryBiometric]);

  return (
    <View style={styles.container}>
      <Text style={styles.title}>SafeSchool</Text>
      <Text style={styles.subtitle}>
        {nombre ? `Hola, ${nombre}` : 'Sesión guardada en este dispositivo'}
      </Text>
      <Text style={styles.hint}>
        Usa {biometricLabel} para reabrir tu sesión de forma rápida.
      </Text>

      {loading ? (
        <ActivityIndicator
          size="large"
          color={colors.primary}
          style={styles.spinner}
        />
      ) : null}

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <PrimaryButton
        title={`Usar ${biometricLabel}`}
        onPress={() => void tryBiometric()}
        loading={loading}
        style={styles.button}
      />

      <PrimaryButton
        title="Usar correo y contraseña"
        onPress={onUsePassword}
        style={styles.secondary}
        variant="secondary"
      />

      <PrimaryButton
        title="Cerrar sesión en este dispositivo"
        onPress={() => {
          void clearSession();
          onUsePassword();
        }}
        style={styles.danger}
        variant="secondary"
      />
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
    marginBottom: spacing.sm,
  },
  hint: {
    fontSize: typography.caption,
    color: colors.textMuted,
    marginBottom: spacing.xl,
  },
  spinner: {
    marginBottom: spacing.md,
  },
  error: {
    color: colors.danger,
    marginBottom: spacing.md,
    fontSize: typography.body,
  },
  button: {
    marginBottom: spacing.sm,
  },
  secondary: {
    marginBottom: spacing.sm,
  },
  danger: {
    marginTop: spacing.md,
  },
});