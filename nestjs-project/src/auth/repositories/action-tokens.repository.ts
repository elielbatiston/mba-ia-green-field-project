import {
  ActionTokenType,
  UserActionToken,
} from '../entities/user-action-token.entity';

export const ACTION_TOKENS_REPOSITORY = Symbol('ACTION_TOKENS_REPOSITORY');

export interface ActionTokensRepository {
  insert(token: UserActionToken): Promise<void>;
  findByHash(
    tokenHash: string,
    type: ActionTokenType,
  ): Promise<UserActionToken | null>;
  /** Invalida (marca como consumidos) os tokens ainda não usados do usuário para o tipo informado. */
  invalidateUnused(
    userId: string,
    type: ActionTokenType,
    now: Date,
  ): Promise<void>;
  /** Consome o token somente se ainda não foi consumido. Retorna `false` em caso de corrida. */
  markConsumed(id: string, now: Date): Promise<boolean>;
}
