import { Inject, Injectable } from '@nestjs/common';
import { type Clock, CLOCK } from '../../common/clock/clock';
import { generateOpaqueToken, hashToken } from '../../common/security/tokens';
import { InvalidActionTokenError } from '../auth.errors';
import {
  ActionTokenType,
  UserActionToken,
} from '../entities/user-action-token.entity';
import {
  ACTION_TOKENS_REPOSITORY,
  type ActionTokensRepository,
} from '../repositories/action-tokens.repository';

export interface IssueActionTokenInput {
  userId: string;
  type: ActionTokenType;
  ttlMs: number;
}

/** Emite e consome tokens de uso único (confirmação de e-mail e redefinição de senha). */
@Injectable()
export class ActionTokenService {
  constructor(
    @Inject(ACTION_TOKENS_REPOSITORY)
    private readonly tokens: ActionTokensRepository,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** Retorna o token em texto puro (enviado ao usuário); só o hash é persistido. */
  async issue({ userId, type, ttlMs }: IssueActionTokenInput): Promise<string> {
    const now = this.clock.now();
    const rawToken = generateOpaqueToken();

    await this.tokens.invalidateUnused(userId, type, now);
    await this.tokens.insert(
      UserActionToken.create({
        userId,
        type,
        tokenHash: hashToken(rawToken),
        ttlMs,
        now,
      }),
    );

    return rawToken;
  }

  /** Consome o token e retorna o id do usuário dono. Qualquer falha lança `InvalidActionTokenError`. */
  async consume(rawToken: string, type: ActionTokenType): Promise<string> {
    const now = this.clock.now();
    const token = await this.tokens.findByHash(hashToken(rawToken), type);

    if (!token || !token.isUsableAt(now)) {
      throw new InvalidActionTokenError();
    }

    const consumed = await this.tokens.markConsumed(token.id, now);
    if (!consumed) {
      throw new InvalidActionTokenError();
    }

    return token.userId;
  }
}
