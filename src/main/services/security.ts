import crypto from 'node:crypto';

/**
 * Hash a user PIN using Node's built-in scrypt with a random per-user salt.
 */
export function hashPin(pin: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pin, salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPin(pin: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(pin, salt, 32);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

/**
 * Generate an unpredictable alphanumeric Code128 member card code.
 * Never sequential (1, 2, 3) to prevent guessing/impersonation.
 */
export function generateMemberCode(): string {
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  const bytes = crypto.randomBytes(8);
  let out = 'OTTS-';
  for (let i = 0; i < bytes.length; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

/**
 * Format an invoice number like INV-20261230-0001.
 */
export function formatInvoiceNumber(dateUtc: string, sequence: number): string {
  const compact = dateUtc.slice(0, 10).replace(/-/g, '');
  return `INV-${compact}-${String(sequence).padStart(4, '0')}`;
}
