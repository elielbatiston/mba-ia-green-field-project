import { compileWithDatabase } from '../../test/utils/compile-with-database';
import { UsersModule } from './users.module';
import { UsersService } from './users.service';

describe('UsersModule (integration)', () => {
  it('should compile and provide UsersService', async () => {
    const moduleRef = await compileWithDatabase(UsersModule);

    expect(moduleRef.get(UsersService)).toBeInstanceOf(UsersService);
    await moduleRef.close();
  });
});
