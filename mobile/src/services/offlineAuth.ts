import { pbkdf2Async } from '@noble/hashes/pbkdf2.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/hashes/utils.js';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import type { Session } from '../context/SessionContext';

const STORAGE_PREFIX = 'safeschool_offline_auth_';
const PBKDF2_ITERATIONS = 120_000;

type OfflineLoginRecord = {
  version: 1;
  email: string;
  salt: string;
  verifier: string;
  session: Session;
};

export type OfflineLoginResult =
  | { kind: 'success'; session: Session }
  | { kind: 'not-found' }
  | { kind: 'invalid' };

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function storageKey(email: string): string {
  const emailHash = bytesToHex(sha256(utf8ToBytes(normalizeEmail(email))));
  return `${STORAGE_PREFIX}${emailHash}`;
}

async function deriveVerifier(password: string, salt: string): Promise<string> {
  const derived = await pbkdf2Async(
    sha256,
    utf8ToBytes(password),
    hexToBytes(salt),
    { c: PBKDF2_ITERATIONS, dkLen: 32 }
  );
  return bytesToHex(derived);
}

function matchesVerifier(expected: string, actual: string): boolean {
  if (expected.length !== actual.length) {
    return false;
  }

  let difference = 0;
  for (let index = 0; index < expected.length; index += 1) {
    difference |= expected.charCodeAt(index) ^ actual.charCodeAt(index);
  }
  return difference === 0;
}

function isOfflineLoginRecord(value: unknown): value is OfflineLoginRecord {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const record = value as Record<string, unknown>;
  const session = record.session;
  if (typeof session !== 'object' || session === null) {
    return false;
  }
  const savedSession = session as Record<string, unknown>;

  return (
    record.version === 1 &&
    typeof record.email === 'string' &&
    typeof record.salt === 'string' &&
    typeof record.verifier === 'string' &&
    typeof savedSession.token === 'string' &&
    (savedSession.rol === 'DOCENTE' ||
      savedSession.rol === 'DIRECTOR' ||
      savedSession.rol === 'PADRE') &&
    typeof savedSession.nombre === 'string' &&
    typeof savedSession.id === 'number'
  );
}

export async function saveOfflineLogin(
  email: string,
  password: string,
  session: Session
): Promise<void> {
  const normalizedEmail = normalizeEmail(email);
  const salt = bytesToHex(await Crypto.getRandomBytesAsync(16));
  const verifier = await deriveVerifier(password, salt);
  const record: OfflineLoginRecord = {
    version: 1,
    email: normalizedEmail,
    salt,
    verifier,
    session,
  };

  const key = storageKey(normalizedEmail);
  await SecureStore.deleteItemAsync(key);
  await SecureStore.setItemAsync(key, JSON.stringify(record));
}

export async function authenticateOffline(
  email: string,
  password: string
): Promise<OfflineLoginResult> {
  const normalizedEmail = normalizeEmail(email);
  const raw = await SecureStore.getItemAsync(storageKey(normalizedEmail));
  if (!raw) {
    return { kind: 'not-found' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('No se pudieron leer los datos de acceso sin conexión.');
  }

  if (!isOfflineLoginRecord(parsed) || parsed.email !== normalizedEmail) {
    throw new Error('Los datos de acceso sin conexión están dañados.');
  }

  const verifier = await deriveVerifier(password, parsed.salt);
  if (!matchesVerifier(parsed.verifier, verifier)) {
    return { kind: 'invalid' };
  }

  return { kind: 'success', session: parsed.session };
}
