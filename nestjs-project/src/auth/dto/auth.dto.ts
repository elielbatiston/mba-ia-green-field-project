import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import {
  IsEmailAddress,
  IsOpaqueToken,
  IsStrongPassword,
  PASSWORD_MAX_LENGTH,
} from './validators';

export class RegisterDto {
  @IsEmailAddress()
  email!: string;

  @IsStrongPassword()
  password!: string;
}

export class LoginDto {
  @IsEmailAddress()
  email!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(PASSWORD_MAX_LENGTH)
  password!: string;
}

export class EmailDto {
  @IsEmailAddress()
  email!: string;
}

export class TokenDto {
  @IsOpaqueToken()
  token!: string;
}

export class ResetPasswordDto {
  @IsOpaqueToken()
  token!: string;

  @IsStrongPassword()
  password!: string;
}
