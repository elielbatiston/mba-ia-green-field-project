import { Injectable } from '@nestjs/common';
import * as argon2 from 'argon2';
import { generateOpaqueToken } from '../../common/security/tokens';

/** Parâmetros argon2id seguindo a recomendação OWASP (19 MiB, 2 iterações). */
// Sem `raw`, a sobrecarga do argon2 devolve string no formato PHC (não Buffer).
const HASH_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
} as const satisfies argon2.HashOptions;

@Injectable()
export class PasswordHasher {
  /**
   * Hash descartável usado quando o e-mail não existe, para que o tempo de
   * resposta do login não revele se a conta existe.
   */
  private readonly placeholder: Promise<string> = argon2.hash(
    generateOpaqueToken(),
    HASH_OPTIONS,
  );

  hash(password: string): Promise<string> {
    return argon2.hash(password, HASH_OPTIONS);
  }

  async verify(hash: string, password: string): Promise<boolean> {
    try {
      return await argon2.verify(hash, password);
    } catch {
      return false;
    }
  }

  placeholderHash(): Promise<string> {
    return this.placeholder;
  }
}
