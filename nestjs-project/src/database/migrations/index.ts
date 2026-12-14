import { MigrationInterface } from 'typeorm';
import { CreateUsers1796989312080 } from './1796989312080-CreateUsers';
import { CreateChannels1796989721355 } from './1796989721355-CreateChannels';
import { CreateUserActionTokens1796990104625 } from './1796990104625-CreateUserActionTokens';
import { CreateRefreshTokens1796991177662 } from './1796991177662-CreateRefreshTokens';
import { AddRefreshTokenReplacedByIndex1797008126407 } from './1797008126407-AddRefreshTokenReplacedByIndex';

/**
 * Ordered list of every migration class. New migrations must be appended here
 * (see migrations-index.spec.ts, which fails if a file is missing).
 */
export const migrations: (new () => MigrationInterface)[] = [
  CreateUsers1796989312080,
  CreateChannels1796989721355,
  CreateUserActionTokens1796990104625,
  CreateRefreshTokens1796991177662,
  AddRefreshTokenReplacedByIndex1797008126407,
];
