import AsyncStorage from '@react-native-async-storage/async-storage';
import type { SalonDocenteResponse } from './emergencias';

const key = (userId: number, emergenciaId: number) =>
  `safeschool_salones_${userId}_${emergenciaId}`;

export async function saveSalonesDocente(
  userId: number,
  emergenciaId: number,
  salones: SalonDocenteResponse[]
): Promise<void> {
  await AsyncStorage.setItem(key(userId, emergenciaId), JSON.stringify(salones));
}

export async function loadSalonesDocente(
  userId: number,
  emergenciaId: number
): Promise<SalonDocenteResponse[] | null> {
  try {
    const raw = await AsyncStorage.getItem(key(userId, emergenciaId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}