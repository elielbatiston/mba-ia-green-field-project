import { IsEmail } from 'class-validator';
import { NormalizeEmail } from './normalize-email.decorator';

export class ResendConfirmationDto {
  /** Trimmed and lowercased before validation. */
  @NormalizeEmail()
  @IsEmail()
  email: string;
}
