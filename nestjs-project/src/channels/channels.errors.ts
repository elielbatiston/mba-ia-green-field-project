import { HttpStatus } from '@nestjs/common';
import { DomainException } from '../common/errors/domain.exception';

export class ChannelHandleUnavailableException extends DomainException {
  readonly code = 'CHANNEL_HANDLE_UNAVAILABLE';
  readonly httpStatus = HttpStatus.CONFLICT;

  constructor() {
    super('Could not allocate a channel handle, please try again');
  }
}
