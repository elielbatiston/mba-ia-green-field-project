import { createHash, randomBytes } from 'node:crypto';

/** Gera um token opaco e URL-safe com entropia criptográfica. */
export function generateOpaqueToken(byteLength = 32): string {
  return randomBytes(byteLength).toString('base64url');
}

/**
 * Hash SHA-256 de tokens de alta entropia. Armazena-se apenas o hash, para que
 * um vazamento do banco não permita reutilizar tokens vigentes.
 */
export function hashToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}
