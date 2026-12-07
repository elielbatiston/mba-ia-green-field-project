import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsString,
  Length,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { normalizeEmail } from '../../users/normalize-email';

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

/** E-mail normalizado (trim + minúsculas) e validado. */
export function IsEmailAddress() {
  return applyDecorators(
    Transform(({ value }: { value: unknown }) =>
      typeof value === 'string' ? normalizeEmail(value) : value,
    ),
    IsEmail({}, { message: 'Informe um e-mail válido.' }),
    MaxLength(254),
  );
}

/** Senha com mínimo de 8 caracteres, ao menos uma letra e um número. */
export function IsStrongPassword() {
  return applyDecorators(
    IsString({ message: 'A senha deve ser um texto.' }),
    MinLength(PASSWORD_MIN_LENGTH, {
      message: `A senha deve ter pelo menos ${PASSWORD_MIN_LENGTH} caracteres.`,
    }),
    MaxLength(PASSWORD_MAX_LENGTH, {
      message: `A senha deve ter no máximo ${PASSWORD_MAX_LENGTH} caracteres.`,
    }),
    Matches(/[A-Za-z]/, {
      message: 'A senha deve conter pelo menos uma letra.',
    }),
    Matches(/\d/, { message: 'A senha deve conter pelo menos um número.' }),
  );
}

/** Token opaco enviado por e-mail (base64url de 32 bytes tem 43 caracteres). */
export function IsOpaqueToken() {
  return applyDecorators(
    IsString(),
    Length(20, 200, { message: 'Token inválido.' }),
  );
}
