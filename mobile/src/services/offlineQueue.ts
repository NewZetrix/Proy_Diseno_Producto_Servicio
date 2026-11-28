import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEY = 'safeschool_offline_queue';
const queueListeners = new Set<() => void>();
let queueMutation = Promise.resolve();

export type OfflineAction = {
  id: string;
  type: 'CONFIRMAR_SALON';
  userId?: number;
  emergenciaId: number;
  salonId: number;
  createdAt: string;
};

function isOfflineAction(value: unknown): value is OfflineAction {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const action = value as Partial<OfflineAction>;
  return (
    typeof action.id === 'string' &&
    action.type === 'CONFIRMAR_SALON' &&
    (action.userId === undefined || typeof action.userId === 'number') &&
    typeof action.emergenciaId === 'number' &&
    typeof action.salonId === 'number' &&
    typeof action.createdAt === 'string'
  );
}

async function readQueue(): Promise<OfflineAction[]> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  if (!raw) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('No se pudo leer la cola de acciones sin conexión.');
  }
  if (!Array.isArray(parsed) || !parsed.every(isOfflineAction)) {
    throw new Error('La cola de acciones sin conexión está dañada.');
  }
  return parsed;
}

async function writeQueue(queue: OfflineAction[]): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(queue));
  queueListeners.forEach(listener => listener());
}

export async function getQueue(): Promise<OfflineAction[]> {
  return readQueue();
}

export function subscribeOfflineQueue(listener: () => void): () => void {
  queueListeners.add(listener);
  return () => queueListeners.delete(listener);
}

async function serializeQueueMutation<T>(operation: () => Promise<T>): Promise<T> {
  const previousMutation = queueMutation;
  let releaseMutation: () => void = () => undefined;
  queueMutation = new Promise<void>(resolve => {
    releaseMutation = () => resolve();
  });
  await previousMutation;

  try {
    return await operation();
  } finally {
    releaseMutation();
  }
}

export async function enqueueConfirmarSalon(
  userId: number,
  emergenciaId: number,
  salonId: number
): Promise<OfflineAction> {
  return serializeQueueMutation(async () => {
    const queue = await readQueue();

    const existing = queue.find(
      a =>
        a.type === 'CONFIRMAR_SALON' &&
        a.userId === userId &&
        a.emergenciaId === emergenciaId &&
        a.salonId === salonId
    );
    if (existing) {
      return existing;
    }

    const action: OfflineAction = {
      id: `${Date.now()}-${emergenciaId}-${salonId}`,
      type: 'CONFIRMAR_SALON',
      userId,
      emergenciaId,
      salonId,
      createdAt: new Date().toISOString(),
    };

    queue.push(action);
    await writeQueue(queue);
    return action;
  });
}

export async function removeFromQueue(id: string): Promise<void> {
  await serializeQueueMutation(async () => {
    const queue = await readQueue();
    await writeQueue(queue.filter(a => a.id !== id));
  });
}

export async function queueLength(): Promise<number> {
  const queue = await readQueue();
  return queue.length;
}