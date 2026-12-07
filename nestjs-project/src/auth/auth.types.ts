/** Usuário autenticado extraído do access token (claim `sub`). */
export interface AuthenticatedUser {
  id: string;
}

export interface AccessTokenResponse {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
}

export interface SessionTokens extends AccessTokenResponse {
  refreshToken: string;
}

export interface ProfileResponse {
  id: string;
  email: string;
  emailConfirmed: boolean;
  channel: { id: string; name: string } | null;
}
