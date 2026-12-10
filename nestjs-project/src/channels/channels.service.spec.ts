import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Channel } from './channel.entity';
import { ChannelHandleUnavailableException } from './channels.errors';
import { ChannelsService } from './channels.service';

describe('ChannelsService', () => {
  const repository = {
    existsBy: jest.fn(),
    create: jest.fn((data: Partial<Channel>) => data),
    save: jest.fn((data: Partial<Channel>) => Promise.resolve(data)),
  };
  let service: ChannelsService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        ChannelsService,
        { provide: getRepositoryToken(Channel), useValue: repository },
      ],
    }).compile();
    service = moduleRef.get(ChannelsService);
  });

  it('should use the base handle when it is free', async () => {
    repository.existsBy.mockResolvedValue(false);

    const channel = await service.createForUser(undefined, 'id', 'ana@x.com');

    expect(channel).toEqual({
      userId: 'id',
      handle: 'ana',
      name: 'ana',
      description: null,
    });
  });

  it('should suffix the handle when the base is taken', async () => {
    repository.existsBy.mockResolvedValueOnce(true).mockResolvedValue(false);

    const channel = await service.createForUser(undefined, 'id', 'ana@x.com');

    expect(channel.handle).toMatch(/^ana_[a-z0-9]{3}$/);
  });

  it('should throw when all 5 candidates are taken', async () => {
    repository.existsBy.mockResolvedValue(true);

    await expect(
      service.createForUser(undefined, 'id', 'ana@x.com'),
    ).rejects.toThrow(ChannelHandleUnavailableException);
    expect(repository.existsBy).toHaveBeenCalledTimes(5);
    expect(repository.save).not.toHaveBeenCalled();
  });
});
