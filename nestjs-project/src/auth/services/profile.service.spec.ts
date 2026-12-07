import { UnauthorizedException } from '@nestjs/common';
import {
  AuthFixtures,
  createAuthFixtures,
} from '../../../test/support/unit-fixtures';
import { ProfileService } from './profile.service';

describe('ProfileService', () => {
  let fx: AuthFixtures;
  let service: ProfileService;

  beforeEach(() => {
    fx = createAuthFixtures();
    service = fx.profile;
  });

  it('retorna o perfil com canal e status de confirmação', async () => {
    await fx.registration.register({
      email: 'ana@example.com',
      password: 'Senha123',
    });
    const userId = fx.db.findUserByEmail('ana@example.com')?.id as string;

    await expect(service.getProfile(userId)).resolves.toEqual({
      id: userId,
      email: 'ana@example.com',
      emailConfirmed: false,
      channel: { id: expect.any(String), name: 'ana' },
    });
  });

  it('retorna channel null quando o usuário não possui canal', async () => {
    await fx.registration.register({
      email: 'ana@example.com',
      password: 'Senha123',
    });
    const userId = fx.db.findUserByEmail('ana@example.com')?.id as string;
    fx.db.channels.clear();

    const profile = await service.getProfile(userId);

    expect(profile.channel).toBeNull();
  });

  it('lança UnauthorizedException quando o usuário não existe', async () => {
    await expect(service.getProfile('inexistente')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });
});
