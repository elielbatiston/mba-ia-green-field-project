import { RefreshToken } from '../../src/auth/entities/refresh-token.entity';
import { UserActionToken } from '../../src/auth/entities/user-action-token.entity';
import { Channel } from '../../src/channels/channel.entity';
import { User } from '../../src/users/user.entity';

/** Every entity of the app. Test data sources pass this to TypeORM. */
export const testEntities = [User, Channel, UserActionToken, RefreshToken];
