import { IsHexadecimal, Length } from 'class-validator';

export class ConfirmEmailDto {
  @IsHexadecimal()
  @Length(64, 64)
  token: string;
}
