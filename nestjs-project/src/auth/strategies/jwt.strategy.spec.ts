import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtStrategy } from './jwt.strategy';

describe('JwtStrategy', () => {
  const SECRET = 'strategy-test-secret-with-at-least-32-chars';
  const getConfig = jest.fn(() => SECRET);
  const config = { get: getConfig } as unknown as ConfigService;

  const strategy = new JwtStrategy(
    config as unknown as ConstructorParameters<typeof JwtStrategy>[0],
  );

  it('lê o segredo do ConfigService', () => {
    expect(getConfig).toHaveBeenCalledWith('JWT_ACCESS_SECRET', {
      infer: true,
    });
  });

  it('converte o claim sub no usuário autenticado', () => {
    expect(strategy.validate({ sub: 'user-1' })).toEqual({ id: 'user-1' });
  });

  it.each([[undefined], [123], [null], [{}]])(
    'rejeita payload com sub inválido (%p)',
    (sub) => {
      expect(() => strategy.validate({ sub })).toThrow(UnauthorizedException);
    },
  );
});
