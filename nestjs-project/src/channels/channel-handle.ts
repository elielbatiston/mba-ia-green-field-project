import { randomBytes, randomInt } from 'node:crypto';

export const CHANNEL_HANDLE_MAX_LENGTH = 50;

const SUFFIX_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';
const SUFFIX_LENGTH = 3;
/** Leaves room for `_` and the suffix. */
const BASE_MAX_LENGTH = CHANNEL_HANDLE_MAX_LENGTH - SUFFIX_LENGTH - 1;

export function buildBaseHandle(email: string): string {
  const [prefix] = email.split('@');
  const base = prefix
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, BASE_MAX_LENGTH);
  return base || `user_${randomBytes(4).toString('hex')}`;
}

export function withRandomSuffix(base: string): string {
  const suffix = Array.from({ length: SUFFIX_LENGTH }, () =>
    SUFFIX_ALPHABET.charAt(randomInt(SUFFIX_ALPHABET.length)),
  ).join('');
  return `${base}_${suffix}`;
}
