import { IsEmail } from 'class-validator';
import { NormalizedEmail } from './normalized-email.decorator';

export class ForgotPasswordDto {
  @NormalizedEmail()
  @IsEmail()
  email: string;
}
