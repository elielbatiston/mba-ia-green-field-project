import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ActionTokensService } from './action-tokens.service';
import { RefreshTokensService } from './refresh-tokens.service';

/** How long a token row is kept after it expires. */
const RETENTION_MS = 7 * 24 * 60 * 60 * 1000;

export interface DeletedTokenCounts {
  refreshTokens: number;
  actionTokens: number;
}

@Injectable()
export class TokenCleanupService {
  private readonly logger = new Logger(TokenCleanupService.name);

  constructor(
    private readonly refreshTokensService: RefreshTokensService,
    private readonly actionTokensService: ActionTokensService,
  ) {}

  @Cron(CronExpression.EVERY_DAY_AT_3AM, { name: 'auth-token-cleanup' })
  async deleteExpiredTokens(): Promise<DeletedTokenCounts> {
    const cutoff = new Date(Date.now() - RETENTION_MS);
    const refreshTokens =
      await this.refreshTokensService.deleteExpiredBefore(cutoff);
    const actionTokens =
      await this.actionTokensService.deleteExpiredBefore(cutoff);

    this.logger.log(
      `Deleted ${refreshTokens} refresh tokens and ${actionTokens} action tokens`,
    );
    return { refreshTokens, actionTokens };
  }
}
