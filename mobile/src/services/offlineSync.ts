import { ApiError } from './api';
import { confirmarSalonASalvo } from './emergencias';
import { getQueue, removeFromQueue, type OfflineAction } from './offlineQueue';

export type SyncResult = {
  processed: number;
  remaining: number;
  discarded: number;
  stoppedReason?: 'offline' | 'unauthorized' | 'forbidden' | 'error';
  message?: string;
};

/**
 * Procesa la cola offline en orden.
 * - OK o salón ya confirmado → se quita de la cola
 * - Sin red (status 0) → se detiene para reintentar después
 * - 401 → se detiene (hay que volver a iniciar sesión)
 */
export async function processQueue(
  token: string | null | undefined,
  userId: number | null
): Promise<SyncResult> {
  if (!token) {
    return {
      processed: 0,
      remaining: await pendingCount(),
      discarded: 0,
      stoppedReason: 'unauthorized',
    };
  }

  const allActions = await getQueue();
  const queue = allActions.filter(
    action =>
      action.userId === userId ||
      action.userId === undefined
  );
  let processed = 0;
  let discarded = 0;

  for (const action of queue) {
    try {
      await ejecutarAccion(action, token);
      await removeFromQueue(action.id);
      processed += 1;
    } catch (e) {
      if (e instanceof ApiError) {
        if (e.status === 0) {
          return {
            processed,
            remaining: await pendingCount(),
            discarded,
            stoppedReason: 'offline',
          };
        }
        if (e.status === 401) {
          return {
            processed,
            remaining: await pendingCount(),
            discarded,
            stoppedReason: 'unauthorized',
          };
        }
        if (e.status === 403) {
          return {
            processed,
            remaining: await pendingCount(),
            discarded,
            stoppedReason: 'forbidden',
            message: e.message,
          };
        }
        if (e.status === 409) {
          await removeFromQueue(action.id);
          processed += 1;
          discarded += 1;
          continue;
        }
      }
      return {
        processed,
        remaining: await pendingCount(),
        discarded,
        stoppedReason: 'error',
        message: e instanceof Error ? e.message : 'Error desconocido al sincronizar.',
      };
    }
  }

  return { processed, remaining: await pendingCount(), discarded };
}

async function ejecutarAccion(action: OfflineAction, token: string): Promise<void> {
  if (action.type === 'CONFIRMAR_SALON') {
    await confirmarSalonASalvo(token, action.emergenciaId, action.salonId);
    return;
  }
  // Tipos futuros: ampliar aquí
}

async function pendingCount(): Promise<number> {
  return (await getQueue()).length;
}