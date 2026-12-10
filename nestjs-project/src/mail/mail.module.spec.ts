import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import appConfig from '../config/app.config';
import { MailModule } from './mail.module';
import { MailService } from './mail.service';

describe('MailModule', () => {
  it('should compile with the mail namespace', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          load: [appConfig],
        }),
        MailModule,
      ],
    }).compile();

    expect(moduleRef.get(MailService)).toBeInstanceOf(MailService);
    await moduleRef.close();
  });
});
