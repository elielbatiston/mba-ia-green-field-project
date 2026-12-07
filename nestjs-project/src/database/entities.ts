import { Channel } from '../channels/channel.entity';
import { RefreshToken } from '../auth/entities/refresh-token.entity';
import { UserActionToken } from '../auth/entities/user-action-token.entity';
import { User } from '../users/user.entity';

export const ENTITIES = [User, Channel, UserActionToken, RefreshToken];
