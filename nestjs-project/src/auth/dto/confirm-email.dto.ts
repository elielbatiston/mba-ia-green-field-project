import { IsHexadecimal, Length } from 'class-validator';
import { ACTION_TOKEN_LENGTH } from '../auth.constants';

export class ConfirmEmailDto {
  /** Token received in the confirmation email. */
  @IsHexadecimal()
  @Length(ACTION_TOKEN_LENGTH, ACTION_TOKEN_LENGTH)
  token: string;
}
