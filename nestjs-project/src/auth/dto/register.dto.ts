import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';
import { NormalizedEmail } from './normalized-email.decorator';

export class RegisterDto {
  @NormalizedEmail()
  @IsEmail()
  @MaxLength(254)
  email: string;

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password: string;
}
