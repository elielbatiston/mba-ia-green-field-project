import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { LoginDto, RegisterDto, ResetPasswordDto, TokenDto } from './auth.dto';

async function errorsFor<T extends object>(
  cls: new () => T,
  body: Record<string, unknown>,
) {
  const instance = plainToInstance(cls, body);
  const errors = await validate(instance, {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  return errors.map((error) => error.property);
}

describe('DTOs de autenticação', () => {
  describe('RegisterDto', () => {
    it('aceita payload válido', async () => {
      await expect(
        errorsFor(RegisterDto, {
          email: 'ana@example.com',
          password: 'Senha123',
        }),
      ).resolves.toEqual([]);
    });

    it('normaliza o e-mail (trim e minúsculas) durante a transformação', () => {
      const dto = plainToInstance(RegisterDto, {
        email: '  ANA@Example.COM ',
        password: 'Senha123',
      });

      expect(dto.email).toBe('ana@example.com');
    });

    it.each([
      ['password', { email: 'ana@example.com', password: 'curta1' }],
      [
        'password',
        { email: 'ana@example.com', password: 'a'.repeat(129) + '1' },
      ],
      ['password', { email: 'ana@example.com', password: 'somenteletras' }],
      ['password', { email: 'ana@example.com', password: '12345678' }],
      ['password', { email: 'ana@example.com', password: 12345678 }],
      ['email', { email: 'x'.repeat(250) + '@a.com', password: 'Senha123' }],
      ['email', { email: 'sem-arroba', password: 'Senha123' }],
    ])('rejeita campo inválido: %s', async (field, body) => {
      await expect(errorsFor(RegisterDto, body)).resolves.toContain(field);
    });
  });

  describe('LoginDto', () => {
    it('exige e-mail válido e senha não vazia', async () => {
      await expect(
        errorsFor(LoginDto, { email: 'ana@example.com', password: 'x' }),
      ).resolves.toEqual([]);
      await expect(
        errorsFor(LoginDto, { email: 'ana@example.com', password: '' }),
      ).resolves.toContain('password');
    });

    it('não impõe regra de força na senha (validada apenas no cadastro)', async () => {
      await expect(
        errorsFor(LoginDto, { email: 'ana@example.com', password: 'fraca' }),
      ).resolves.toEqual([]);
    });
  });

  describe('TokenDto e ResetPasswordDto', () => {
    it('aceita token opaco de tamanho razoável', async () => {
      await expect(
        errorsFor(TokenDto, { token: 'a'.repeat(43) }),
      ).resolves.toEqual([]);
    });

    it('rejeita token muito curto ou muito longo', async () => {
      await expect(errorsFor(TokenDto, { token: 'curto' })).resolves.toContain(
        'token',
      );
      await expect(
        errorsFor(TokenDto, { token: 'a'.repeat(201) }),
      ).resolves.toContain('token');
    });

    it('valida a nova senha no reset', async () => {
      await expect(
        errorsFor(ResetPasswordDto, {
          token: 'a'.repeat(43),
          password: 'fraca',
        }),
      ).resolves.toContain('password');
    });
  });
});
