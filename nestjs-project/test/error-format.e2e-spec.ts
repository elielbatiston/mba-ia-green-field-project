import {
  Body,
  Controller,
  Get,
  INestApplication,
  Module,
  Post,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { IsString } from 'class-validator';
import request from 'supertest';
import { App } from 'supertest/types';
import { configureApp } from '../src/app.setup';
import { createE2eApp } from './utils/create-e2e-app';

class ProbeDto {
  @IsString()
  name: string;
}

@Controller('probe')
class ProbeController {
  @Get('boom')
  boom(): never {
    throw new Error('secret database detail');
  }

  @Post()
  echo(@Body() dto: ProbeDto): ProbeDto {
    return dto;
  }
}

@Module({ controllers: [ProbeController] })
class ProbeModule {}

describe('Error format (e2e)', () => {
  describe('through the application', () => {
    let app: INestApplication<App>;

    beforeAll(async () => {
      app = await createE2eApp();
    });

    afterAll(async () => {
      await app.close();
    });

    it('returns the uniform 404 shape for an unknown route', async () => {
      const res = await request(app.getHttpServer())
        .get('/does-not-exist')
        .expect(404);

      expect(res.body).toEqual({
        statusCode: 404,
        error: 'NOT_FOUND',
        message: expect.any(String) as string,
      });
    });

    it('returns the uniform 400 shape for malformed JSON', async () => {
      const res = await request(app.getHttpServer())
        .post('/does-not-exist')
        .set('Content-Type', 'application/json')
        .send('{oops')
        .expect(400);

      expect(res.body).toMatchObject({ statusCode: 400, error: 'BAD_REQUEST' });
    });
  });

  describe('through configureApp with a probe controller', () => {
    let app: INestApplication<App>;

    beforeAll(async () => {
      const moduleFixture = await Test.createTestingModule({
        imports: [ProbeModule],
      }).compile();
      app = moduleFixture.createNestApplication();
      configureApp(app);
      await app.init();
    });

    afterAll(async () => {
      await app.close();
    });

    it('hides the original error behind INTERNAL_ERROR', async () => {
      const res = await request(app.getHttpServer())
        .get('/probe/boom')
        .expect(500);

      expect(res.body).toEqual({
        statusCode: 500,
        error: 'INTERNAL_ERROR',
        message: 'Internal server error',
      });
      expect(res.text).not.toContain('secret database detail');
    });

    it('rejects undeclared properties with VALIDATION_ERROR', async () => {
      const res = await request(app.getHttpServer())
        .post('/probe')
        .send({ name: 'ana', admin: true })
        .expect(400);

      expect(res.body).toEqual({
        statusCode: 400,
        error: 'VALIDATION_ERROR',
        message: ['property admin should not exist'],
      });
    });
  });
});
