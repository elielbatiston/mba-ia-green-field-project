import {
  Body,
  Controller,
  Get,
  INestApplication,
  Logger,
  Post,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { IsString } from 'class-validator';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';

class ProbeDto {
  @IsString()
  name: string;
}

@Controller('probe')
class ProbeController {
  @Get('crash')
  crash(): never {
    throw new Error('secret internal detail');
  }

  @Post()
  create(@Body() dto: ProbeDto): ProbeDto {
    return dto;
  }
}

describe('Error format (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [ProbeController],
    }).compile();
    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();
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
      message: 'Cannot GET /does-not-exist',
    });
  });

  it('hides unhandled errors behind a 500 INTERNAL_ERROR', async () => {
    const logError = jest.spyOn(Logger.prototype, 'error').mockImplementation();

    const res = await request(app.getHttpServer())
      .get('/probe/crash')
      .expect(500);

    expect(res.body).toEqual({
      statusCode: 500,
      error: 'INTERNAL_ERROR',
      message: 'Internal server error',
    });
    expect(res.text).not.toContain('secret internal detail');
    logError.mockRestore();
  });

  it('rejects an undeclared property with VALIDATION_ERROR', async () => {
    const res = await request(app.getHttpServer())
      .post('/probe')
      .send({ name: 'ok', extra: true })
      .expect(400);

    expect(res.body).toEqual({
      statusCode: 400,
      error: 'VALIDATION_ERROR',
      message: ['property extra should not exist'],
    });
  });
});
