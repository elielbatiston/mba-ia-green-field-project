import { MigrationInterface } from 'typeorm';
import { CreateUsers1796920377001 } from './1796920377001-CreateUsers';
import { CreateChannels1796920462404 } from './1796920462404-CreateChannels';
import { CreateUserActionTokens1796920551354 } from './1796920551354-CreateUserActionTokens';
import { CreateRefreshTokens1796920614991 } from './1796920614991-CreateRefreshTokens';

/**
 * Ordered list of every migration class. New migrations must be appended here
 * (see migrations-index.spec.ts, which fails if a file is missing).
 */
export const migrations: (new () => MigrationInterface)[] = [
  CreateUsers1796920377001,
  CreateChannels1796920462404,
  CreateUserActionTokens1796920551354,
  CreateRefreshTokens1796920614991,
];
