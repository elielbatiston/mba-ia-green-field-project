import { ModuleMetadata } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import appConfig from '../../src/config/app.config';
import { DatabaseModule } from '../../src/database/database.module';
import { testEntities } from './test-entities';

/**
 * Compiles the given modules on top of the real DatabaseModule. Every entity is
 * registered because relations cross module boundaries and `autoLoadEntities`
 * only sees the ones some imported module declares.
 */
export function compileWithDatabase(
  ...modules: NonNullable<ModuleMetadata['imports']>
): Promise<TestingModule> {
  return Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({
        isGlobal: true,
        ignoreEnvFile: true,
        load: [appConfig],
      }),
      DatabaseModule,
      ...modules,
      TypeOrmModule.forFeature(testEntities),
    ],
  }).compile();
}
