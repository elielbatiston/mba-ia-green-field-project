import { compileWithDatabase } from '../../test/utils/compile-with-database';
import { UsersController } from './users.controller';
import { UsersModule } from './users.module';
import { UsersService } from './users.service';

describe('UsersModule (integration)', () => {
  it('should compile with its controller and service', async () => {
    const moduleRef = await compileWithDatabase(UsersModule);

    expect(moduleRef.get(UsersService)).toBeInstanceOf(UsersService);
    expect(moduleRef.get(UsersController)).toBeInstanceOf(UsersController);
    await moduleRef.close();
  });
});
