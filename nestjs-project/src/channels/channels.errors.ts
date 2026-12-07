import { HttpStatus } from '@nestjs/common';
import { DomainError } from '../common/errors/domain-error';

export class ChannelNameUnavailableError extends DomainError {
  constructor() {
    super(
      'CHANNEL_NAME_UNAVAILABLE',
      HttpStatus.CONFLICT,
      'Não foi possível reservar um nome de canal para este e-mail.',
    );
  }
}
