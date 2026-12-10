import { IsEmail } from 'class-validator';
import { NormalizedEmail } from './normalized-email.decorator';

export class ResendConfirmationDto {
  @NormalizedEmail()
  @IsEmail()
  email: string;
}
