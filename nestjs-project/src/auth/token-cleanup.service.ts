import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ActionTokensService } from './action-tokens.service';
import { TOKEN_CLEANUP } from './auth.constants';
import { RefreshTokensService } from './refresh-tokens.service';

@Injectable()
export class TokenCleanupService {
  private readonly logger = new Logger(TokenCleanupService.name);

  constructor(
    private readonly refreshTokens: RefreshTokensService,
    private readonly actionTokens: ActionTokensService,
  ) {}

  /** Expired rows are kept for a retention period before being deleted. */
  @Cron(CronExpression.EVERY_DAY_AT_3AM, { name: TOKEN_CLEANUP.JOB_NAME })
  async cleanup(): Promise<{ refreshTokens: number; actionTokens: number }> {
    const cutoff = new Date(Date.now() - TOKEN_CLEANUP.RETENTION_MS);
    const deleted = {
      refreshTokens: await this.refreshTokens.deleteExpiredBefore(cutoff),
      actionTokens: await this.actionTokens.deleteExpiredBefore(cutoff),
    };
    this.logger.log(
      `Deleted ${deleted.refreshTokens} refresh token(s) and ${deleted.actionTokens} action token(s)`,
    );
    return deleted;
  }
}
