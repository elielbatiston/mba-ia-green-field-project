import { Response } from 'supertest';

/** The first `Set-Cookie` header, with its attributes. */
export function setCookie(res: Response): string {
  const [header] = res.get('Set-Cookie') ?? [];
  return header;
}

/** The `name=value` pair a browser would send back. */
export function cookieOf(res: Response): string {
  return setCookie(res).split(';')[0];
}
