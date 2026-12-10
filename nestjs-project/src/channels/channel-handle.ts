import { randomBytes, randomInt } from 'crypto';

/** Leaves room for the `_xxx` suffix inside the 50-character column. */
const MAX_BASE_LENGTH = 46;
const SUFFIX_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';
const SUFFIX_LENGTH = 3;

/** URL-safe handle from the email prefix (TD-10). */
export function buildBaseHandle(email: string): string {
  const base = email
    .split('@')[0]
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, MAX_BASE_LENGTH);
  return base || `user_${randomBytes(4).toString('hex')}`;
}

export function withRandomSuffix(base: string): string {
  const suffix = Array.from(
    { length: SUFFIX_LENGTH },
    () => SUFFIX_ALPHABET[randomInt(SUFFIX_ALPHABET.length)],
  ).join('');
  return `${base}_${suffix}`;
}
