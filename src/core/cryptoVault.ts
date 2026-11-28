const PAYLOAD_PREFIX = 'KASA1:';
const PBKDF2_ITERATIONS = 100_000;
const SALT_BYTES = 16;
const IV_BYTES = 12;

export interface SavedVaultEntry {
  id: string;
  title: string;
  payload: string;
  createdAt: string;
}

function getSubtleCrypto(): SubtleCrypto {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Bu tarayıcıda Web Crypto API desteklenmiyor.');
  }
  return subtle;
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(base64, 'base64'));
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function deriveAesKey(password: string, salt: Uint8Array): Promise<CryptoKey> {
  const subtle = getSubtleCrypto();
  const encoder = new TextEncoder();
  const keyMaterial = await subtle.importKey(
    'raw',
    encoder.encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );

  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

/**
 * Encrypts UTF-8 plaintext with AES-256-GCM using a password-derived key (PBKDF2-SHA256).
 * Output format: `KASA1:<base64(salt[16] + iv[12] + ciphertext)>`
 */
export async function encryptNote(plaintext: string, password: string): Promise<string> {
  if (!plaintext.trim()) {
    throw new Error('Şifrelenecek metin boş olamaz.');
  }
  if (!password || password.length < 4) {
    throw new Error('Parola en az 4 karakter olmalıdır.');
  }

  const subtle = getSubtleCrypto();
  const salt = new Uint8Array(SALT_BYTES);
  const iv = new Uint8Array(IV_BYTES);
  globalThis.crypto.getRandomValues(salt);
  globalThis.crypto.getRandomValues(iv);

  const key = await deriveAesKey(password, salt);
  const encoded = new TextEncoder().encode(plaintext);

  const encryptedBuffer = await subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    encoded
  );
  const cipherBytes = new Uint8Array(encryptedBuffer);

  const combined = new Uint8Array(SALT_BYTES + IV_BYTES + cipherBytes.length);
  combined.set(salt, 0);
  combined.set(iv, SALT_BYTES);
  combined.set(cipherBytes, SALT_BYTES + IV_BYTES);

  return `${PAYLOAD_PREFIX}${bytesToBase64(combined)}`;
}

/**
 * Decrypts a `KASA1:...` AES-256-GCM payload using the user's password.
 */
export async function decryptNote(payload: string, password: string): Promise<string> {
  const trimmed = payload.trim();
  if (!trimmed) {
    throw new Error('Çözülecek şifreli veri boş olamaz.');
  }
  if (!password) {
    throw new Error('Lütfen çözümleme parolasını girin.');
  }
  if (!trimmed.startsWith(PAYLOAD_PREFIX)) {
    throw new Error('Geçersiz kasa formatı. Veri "KASA1:" ile başlamalıdır.');
  }

  const base64Body = trimmed.slice(PAYLOAD_PREFIX.length);
  let combined: Uint8Array;
  try {
    combined = base64ToBytes(base64Body);
  } catch {
    throw new Error('Şifreli veri bozuk veya eksik.');
  }

  if (combined.length <= SALT_BYTES + IV_BYTES) {
    throw new Error('Şifreli veri bozuk veya eksik.');
  }

  const salt = combined.slice(0, SALT_BYTES);
  const iv = combined.slice(SALT_BYTES, SALT_BYTES + IV_BYTES);
  const cipherBytes = combined.slice(SALT_BYTES + IV_BYTES);

  const subtle = getSubtleCrypto();
  const key = await deriveAesKey(password, salt);

  try {
    const decryptedBuffer = await subtle.decrypt(
      { name: 'AES-GCM', iv: iv as BufferSource },
      key,
      cipherBytes as BufferSource
    );
    return new TextDecoder().decode(decryptedBuffer);
  } catch {
    throw new Error('Parola hatalı veya şifreli veri değiştirilmiş.');
  }
}

const VAULT_STORAGE_KEY = 'rim_ai_crypto_vault_v1';
const LEGACY_VAULT_STORAGE_KEY = 'cam_ai_crypto_vault_v1';

export function loadSavedVaultEntries(): SavedVaultEntry[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw =
      window.localStorage.getItem(VAULT_STORAGE_KEY) ||
      window.localStorage.getItem(LEGACY_VAULT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedVaultEntry =>
        item &&
        typeof item.id === 'string' &&
        typeof item.title === 'string' &&
        typeof item.payload === 'string' &&
        typeof item.createdAt === 'string'
    );
  } catch {
    return [];
  }
}

export const MAX_VAULT_ENTRIES = 50;

export function saveVaultEntries(entries: SavedVaultEntry[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(
      VAULT_STORAGE_KEY,
      JSON.stringify(entries.slice(0, MAX_VAULT_ENTRIES))
    );
  } catch {
    // Ignore storage quota issues gracefully
  }
}
