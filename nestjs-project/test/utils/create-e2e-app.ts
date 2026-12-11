import { INestApplication, ModuleMetadata } from '@nestjs/common';
import { Test, TestingModuleBuilder } from '@nestjs/testing';
import { App } from 'supertest/types';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';

export async function createE2eApp(
  customize: (builder: TestingModuleBuilder) => TestingModuleBuilder = (b) => b,
  extraControllers: ModuleMetadata['controllers'] = [],
): Promise<INestApplication<App>> {
  const moduleFixture = await customize(
    Test.createTestingModule({
      imports: [AppModule],
      controllers: extraControllers,
    }),
  ).compile();

  const app = moduleFixture.createNestApplication<INestApplication<App>>();
  configureApp(app);
  await app.init();
  return app;
}
