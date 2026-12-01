import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';

const BIOMETRIC_ENABLED_KEY = 'safeschool_biometric_enabled';

export type BiometricCapability = {
  available: boolean;
  enrolled: boolean;
  types: LocalAuthentication.AuthenticationType[];
  label: string;
};

export async function getBiometricCapability(): Promise<BiometricCapability> {
  try {
    const hasHardware = await LocalAuthentication.hasHardwareAsync();
    const enrolled = hasHardware
      ? await LocalAuthentication.isEnrolledAsync()
      : false;
    const types = hasHardware
      ? await LocalAuthentication.supportedAuthenticationTypesAsync()
      : [];

    const hasFace = types.includes(
      LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION
    );
    const hasFingerprint = types.includes(
      LocalAuthentication.AuthenticationType.FINGERPRINT
    );

    let label = 'biometría';
    if (hasFace && hasFingerprint) {
      label = 'huella o rostro';
    } else if (hasFace) {
      label = 'reconocimiento facial';
    } else if (hasFingerprint) {
      label = 'huella digital';
    }

    return {
      available: hasHardware && enrolled,
      enrolled,
      types,
      label,
    };
  } catch {
    return { available: false, enrolled: false, types: [], label: 'biometría' };
  }
}

export async function isBiometricEnabled(): Promise<boolean> {
  try {
    const value = await SecureStore.getItemAsync(BIOMETRIC_ENABLED_KEY);
    return value === '1';
  } catch {
    return false;
  }
}

export async function setBiometricEnabled(enabled: boolean): Promise<void> {
  if (enabled) {
    await SecureStore.setItemAsync(BIOMETRIC_ENABLED_KEY, '1');
  } else {
    await SecureStore.deleteItemAsync(BIOMETRIC_ENABLED_KEY);
  }
}

export async function authenticateWithBiometrics(
  promptMessage = 'Confirma tu identidad para abrir SafeSchool'
): Promise<boolean> {
  const capability = await getBiometricCapability();
  if (!capability.available) {
    return false;
  }

  const result = await LocalAuthentication.authenticateAsync({
    promptMessage,
    cancelLabel: 'Usar contraseña',
    disableDeviceFallback: false,
    fallbackLabel: 'Usar contraseña',
  });

  return result.success === true;
}