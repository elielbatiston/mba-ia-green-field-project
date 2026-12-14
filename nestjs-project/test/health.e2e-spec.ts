import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { createE2eApp } from './utils/create-e2e-app';

describe('HealthController (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    app = await createE2eApp();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('with the database up', () => {
    it('GET /health returns 200 with database up', async () => {
      const res = await request(app.getHttpServer()).get('/health').expect(200);

      const body = res.body as {
        status: string;
        info: { database: { status: string } };
      };
      expect(body.status).toBe('ok');
      expect(body.info.database.status).toBe('up');
    });
  });

  describe('with the database down', () => {
    beforeAll(async () => {
      await app.get(DataSource).destroy();
    });

    it('GET /health returns 503 with database down', async () => {
      const res = await request(app.getHttpServer()).get('/health').expect(503);

      const body = res.body as {
        status: string;
        error: { database: { status: string } };
      };
      expect(body.status).toBe('error');
      expect(body.error.database.status).toBe('down');
    });
  });
});
