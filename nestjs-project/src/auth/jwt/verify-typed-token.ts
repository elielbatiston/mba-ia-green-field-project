import { JsonWebTokenError, JwtService, JwtVerifyOptions } from '@nestjs/jwt';

/**
 * Verifies a JWT and its `typ` claim. Whatever makes the token unacceptable
 * becomes `reject()`; any other failure is rethrown.
 */
export async function verifyTypedToken<T extends { typ: string }>(
  jwtService: JwtService,
  token: string,
  typ: T['typ'],
  reject: () => Error,
  options?: JwtVerifyOptions,
): Promise<T> {
  let payload: T;
  try {
    payload = await jwtService.verifyAsync<T>(token, options);
  } catch (error) {
    // Base class of the expired and not-before errors too.
    if (error instanceof JsonWebTokenError) {
      throw reject();
    }
    throw error;
  }
  if (payload.typ !== typ) {
    throw reject();
  }
  return payload;
}
