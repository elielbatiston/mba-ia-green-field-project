import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { IS_PUBLIC_KEY } from '../../common/decorators/public.decorator';
import { JwtAuthGuard } from './jwt-auth.guard';

describe('JwtAuthGuard', () => {
  const context = {
    getHandler: () => 'handler',
    getClass: () => 'class',
  } as unknown as ExecutionContext;

  function createGuard(isPublic: boolean | undefined) {
    const getAllAndOverride = jest.fn().mockReturnValue(isPublic);
    const reflector = { getAllAndOverride } as unknown as Reflector;
    return { guard: new JwtAuthGuard(reflector), getAllAndOverride };
  }

  it('consulta o metadado @Public no handler e na classe', () => {
    const { guard, getAllAndOverride } = createGuard(true);

    expect(guard.canActivate(context)).toBe(true);

    expect(getAllAndOverride).toHaveBeenCalledWith(IS_PUBLIC_KEY, [
      'handler',
      'class',
    ]);
  });

  it('permite o acesso sem autenticação em rotas públicas', () => {
    const { guard } = createGuard(true);

    expect(guard.canActivate(context)).toBe(true);
  });

  it('delega para a estratégia JWT em rotas protegidas', async () => {
    const { guard } = createGuard(false);
    const passportCanActivate = jest
      .spyOn(AuthGuard('jwt').prototype, 'canActivate')
      .mockResolvedValue(true);

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(passportCanActivate).toHaveBeenCalledWith(context);
    passportCanActivate.mockRestore();
  });
});
