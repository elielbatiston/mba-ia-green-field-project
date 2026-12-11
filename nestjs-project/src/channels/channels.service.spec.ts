import { EntityManager, Repository } from 'typeorm';
import { ChannelHandleUnavailableException } from './channel-handle-unavailable.exception';
import { Channel } from './channel.entity';
import { ChannelsService } from './channels.service';

describe('ChannelsService', () => {
  const repository = {
    existsBy: jest.fn(),
    create: jest.fn((data: Partial<Channel>) => data),
    save: jest.fn((data: Partial<Channel>) => Promise.resolve(data)),
  };
  const manager = {
    getRepository: () => repository,
  } as unknown as EntityManager;
  const service = new ChannelsService({} as Repository<Channel>);

  const createForAna = () =>
    service.createForUser(manager, 'user-id', 'ana@example.com');

  beforeEach(() => {
    jest.clearAllMocks();
    repository.existsBy.mockResolvedValue(false);
  });

  it('should use the base handle when it is free', async () => {
    const channel = await createForAna();

    expect(channel).toEqual({
      userId: 'user-id',
      handle: 'ana',
      name: 'ana',
      description: null,
    });
  });

  it('should use a suffixed handle when the base is taken', async () => {
    repository.existsBy.mockResolvedValueOnce(true);

    const channel = await createForAna();

    expect(channel.handle).toMatch(/^ana_[a-z0-9]{3}$/);
    expect(channel.name).toBe(channel.handle);
  });

  it('should throw when all 5 candidates are taken', async () => {
    repository.existsBy.mockResolvedValue(true);

    const error: unknown = await createForAna().catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ChannelHandleUnavailableException);
    expect(error).toMatchObject({ code: 'CHANNEL_HANDLE_UNAVAILABLE' });
    expect(repository.existsBy).toHaveBeenCalledTimes(5);
    expect(repository.save).not.toHaveBeenCalled();
  });
});
