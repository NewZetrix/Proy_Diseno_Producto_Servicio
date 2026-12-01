import AsyncStorage from '@react-native-async-storage/async-storage';
import type { EmergenciaResponse } from './emergencias';

const KEY = 'safeschool_emergencia_activa';

export async function saveEmergenciaActiva(
  emergencia: EmergenciaResponse
): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(emergencia));
}

export async function loadEmergenciaActiva(): Promise<EmergenciaResponse | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return null;
    return JSON.parse(raw) as EmergenciaResponse;
  } catch {
    return null;
  }
}

export async function clearEmergenciaActiva(): Promise<void> {
  await AsyncStorage.removeItem(KEY);
}