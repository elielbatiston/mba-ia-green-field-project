import {
  IsHexadecimal,
  IsString,
  Length,
  MaxLength,
  MinLength,
} from 'class-validator';
import {
  ACTION_TOKEN_LENGTH,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from '../auth.constants';

export class ResetPasswordDto {
  /** Token received in the password reset email. */
  @IsHexadecimal()
  @Length(ACTION_TOKEN_LENGTH, ACTION_TOKEN_LENGTH)
  token: string;

  /** The new password. */
  @IsString()
  @MinLength(PASSWORD_MIN_LENGTH)
  @MaxLength(PASSWORD_MAX_LENGTH)
  password: string;
}
