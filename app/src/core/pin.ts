/**
 * Screen-lock PIN hashing (PBKDF2-SHA256 via WebCrypto). The PIN is a lock for the screen, not
 * encryption of the data (see docs/specs.md section 9).
 */

export interface StoredPin { hash: string; salt: string }

export const PIN_ITERATIONS = 150_000;
const SALT_BYTES = 16;
const HASH_BITS = 256;

const ARABIC_INDIC = '٠١٢٣٤٥٦٧٨٩';

/** Trims and maps Arabic-Indic digits to ASCII so "١٢٣٤" and "1234" are the same PIN. */
export function normalizePin(raw: string): string {
  return raw.trim().replace(/[٠-٩]/g, (c) => String(ARABIC_INDIC.indexOf(c)));
}

/** A PIN is 4 to 6 digits (after normalization). */
export function isValidPin(raw: string): boolean {
  return /^\d{4,6}$/.test(normalizePin(raw));
}

function toBase64(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

function fromBase64(text: string): Uint8Array {
  const s = atob(text);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

async function derive(pin: string, salt: Uint8Array): Promise<Uint8Array> {
  const subtle = globalThis.crypto.subtle;
  const key = await subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations: PIN_ITERATIONS },
    key,
    HASH_BITS,
  );
  return new Uint8Array(bits);
}

/** Hashes a PIN with a random 16-byte salt (or the given one, for tests). Throws on an invalid PIN. */
export async function hashPin(pin: string, salt?: Uint8Array): Promise<StoredPin> {
  const normalized = normalizePin(pin);
  if (!isValidPin(normalized)) throw new RangeError('PIN must be 4 to 6 digits');
  const s = salt ?? globalThis.crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  return { hash: toBase64(await derive(normalized, s)), salt: toBase64(s) };
}

/** Compares without early exit so timing does not reveal how many bytes matched. */
function equalBytes(a: Uint8Array, b: Uint8Array): boolean {
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0;
}

export async function verifyPin(pin: string, stored: StoredPin): Promise<boolean> {
  const normalized = normalizePin(pin);
  if (!isValidPin(normalized)) return false;
  try {
    const expected = fromBase64(stored.hash);
    return equalBytes(await derive(normalized, fromBase64(stored.salt)), expected);
  } catch {
    return false;
  }
}
