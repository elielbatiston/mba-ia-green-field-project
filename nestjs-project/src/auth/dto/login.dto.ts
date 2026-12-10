import { IsEmail, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { NormalizedEmail } from './normalized-email.decorator';

export class LoginDto {
  @NormalizedEmail()
  @IsEmail()
  email: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  password: string;
}
