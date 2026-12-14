import { IsEmail } from 'class-validator';
import { NormalizeEmail } from './normalize-email.decorator';

export class ForgotPasswordDto {
  /** Trimmed and lowercased before validation. */
  @NormalizeEmail()
  @IsEmail()
  email: string;
}
