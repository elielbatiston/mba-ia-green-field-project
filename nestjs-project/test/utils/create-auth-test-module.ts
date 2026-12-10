import { ConfigModule } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { AuthModule } from '../../src/auth/auth.module';
import appConfig from '../../src/config/app.config';
import { DatabaseModule } from '../../src/database/database.module';
import { MailService } from '../../src/mail/mail.service';

/**
 * AuthModule over the real test database, for service integration specs.
 * Email is replaced: the SMTP path is covered by the MailService spec.
 */
export async function createAuthTestModule(): Promise<TestingModule> {
  const moduleRef = await Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({
        isGlobal: true,
        ignoreEnvFile: true,
        load: [appConfig],
      }),
      DatabaseModule,
      AuthModule,
    ],
  })
    .overrideProvider(MailService)
    .useValue({
      sendEmailConfirmation: jest.fn(),
      sendPasswordReset: jest.fn(),
    })
    .compile();
  await moduleRef.init();
  return moduleRef;
}
