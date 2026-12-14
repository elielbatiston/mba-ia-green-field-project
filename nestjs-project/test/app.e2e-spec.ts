import { INestApplication } from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import request from 'supertest';
import { App } from 'supertest/types';
import { createE2eApp } from './utils/create-e2e-app';

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    app = await createE2eApp();
  });

  afterEach(async () => {
    await app.close();
  });

  it('/ (GET)', () => {
    return request(app.getHttpServer())
      .get('/')
      .expect(200)
      .expect('Hello World!');
  });

  it('should schedule the token cleanup job on boot', () => {
    const jobs = app.get(SchedulerRegistry).getCronJobs();

    expect([...jobs.keys()]).toContain('auth-token-cleanup');
  });
});
