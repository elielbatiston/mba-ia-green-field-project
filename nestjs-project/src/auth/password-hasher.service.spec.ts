import { PasswordHasherService } from './password-hasher.service';

describe('PasswordHasherService', () => {
  const service = new PasswordHasherService();

  beforeAll(async () => {
    await service.onModuleInit();
  });

  it('should hash with Argon2id and the configured cost', async () => {
    const hash = await service.hash('correct horse');

    expect(hash.startsWith('$argon2id$v=19$m=19456,t=2,p=1$')).toBe(true);
  });

  it('should verify only the right password', async () => {
    const hash = await service.hash('correct horse');

    await expect(service.verify(hash, 'correct horse')).resolves.toBe(true);
    await expect(service.verify(hash, 'wrong horse')).resolves.toBe(false);
  });

  it('should always answer false to a dummy verification', async () => {
    await expect(service.verifyDummy('anything')).resolves.toBe(false);
  });
});
