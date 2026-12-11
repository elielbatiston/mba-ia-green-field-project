export const AUTH_MAIL_EVENTS = {
  confirmationRequested: 'auth.confirmation-requested',
  passwordResetRequested: 'auth.password-reset-requested',
} as const;

abstract class AuthMailEvent {
  constructor(
    readonly userId: string,
    readonly email: string,
    readonly rawToken: string,
  ) {}
}

export class ConfirmationRequestedEvent extends AuthMailEvent {}

export class PasswordResetRequestedEvent extends AuthMailEvent {}
