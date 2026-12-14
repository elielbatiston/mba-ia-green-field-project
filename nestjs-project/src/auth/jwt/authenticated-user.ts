import type { Request } from 'express';

export interface AuthenticatedUser {
  id: string;
}

/** A request that went through `JwtAuthGuard`. */
export type AuthenticatedRequest = Request & { user: AuthenticatedUser };
