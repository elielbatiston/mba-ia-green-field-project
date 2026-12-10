import type { Channel } from '../channels/channel.entity';
import type { User } from './user.entity';

/** The `User` representation of the API: no field is ever omitted. */
export interface UserResponse {
  id: string;
  email: string;
  emailConfirmedAt: string | null;
  createdAt: string;
  channel: {
    id: string;
    handle: string;
    name: string;
    description: string | null;
  };
}

export function toUserResponse(user: User, channel: Channel): UserResponse {
  return {
    id: user.id,
    email: user.email,
    emailConfirmedAt: user.emailConfirmedAt?.toISOString() ?? null,
    createdAt: user.createdAt.toISOString(),
    channel: {
      id: channel.id,
      handle: channel.handle,
      name: channel.name,
      description: channel.description ?? null,
    },
  };
}
