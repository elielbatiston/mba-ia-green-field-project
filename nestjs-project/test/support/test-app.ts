import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getDataSourceToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { configureApp } from '../../src/app.setup';
import { AppModule } from '../../src/app.module';
import { CLOCK } from '../../src/common/clock/clock';
import { CHANNELS_REPOSITORY } from '../../src/channels/channels.repository';
import { MAIL_SENDER } from '../../src/mail/mail-sender';
import { USERS_REPOSITORY } from '../../src/users/users.repository';
import { ACTION_TOKENS_REPOSITORY } from '../../src/auth/repositories/action-tokens.repository';
import { REFRESH_TOKENS_REPOSITORY } from '../../src/auth/repositories/refresh-tokens.repository';
import { FakeClock, FakeMailSender } from './fakes';
import {
  InMemoryActionTokensRepository,
  InMemoryChannelsRepository,
  InMemoryDatabase,
  InMemoryRefreshTokensRepository,
  InMemoryUsersRepository,
} from './in-memory-repositories';

export interface TestApp {
  app: INestApplication;
  mail: FakeMailSender;
  clock: FakeClock;
  db: InMemoryDatabase;
}

/**
 * Sobe a aplicação completa (módulos, guards, filtros, pipes) trocando apenas
 * a persistência por repositórios em memória, o envio de e-mail por um fake e o relógio por um controlável.
 */
export async function createTestApp(): Promise<TestApp> {
  const db = new InMemoryDatabase();
  const mail = new FakeMailSender();
  const clock = new FakeClock();

  // O TypeORM não deve conectar nos testes e2e: os repositórios que dependeriam do DataSource são substituídos.
  const dataSourceStub = {
    isInitialized: false,
    destroy: async () => undefined,
  } as unknown as DataSource;

  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(getDataSourceToken())
    .useValue(dataSourceStub)
    .overrideProvider(USERS_REPOSITORY)
    .useValue(new InMemoryUsersRepository(db))
    .overrideProvider(CHANNELS_REPOSITORY)
    .useValue(new InMemoryChannelsRepository(db))
    .overrideProvider(ACTION_TOKENS_REPOSITORY)
    .useValue(new InMemoryActionTokensRepository(db))
    .overrideProvider(REFRESH_TOKENS_REPOSITORY)
    .useValue(new InMemoryRefreshTokensRepository(db))
    .overrideProvider(MAIL_SENDER)
    .useValue(mail)
    .overrideProvider(CLOCK)
    .useValue(clock)
    .compile();

  const app = moduleRef.createNestApplication();
  configureApp(app);
  await app.init();

  return { app, mail, clock, db };
}
