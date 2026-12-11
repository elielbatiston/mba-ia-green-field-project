import { PasswordHasherService } from './password-hasher.service';

describe('PasswordHasherService', () => {
  const service = new PasswordHasherService();

  beforeAll(async () => {
    await service.onModuleInit();
  });

  it('should hash with Argon2id and the OWASP minimum parameters', async () => {
    const hash = await service.hash('correct horse');

    expect(hash.startsWith('$argon2id$v=19$m=19456,t=2,p=1$')).toBe(true);
  });

  it('should verify only the password that was hashed', async () => {
    const hash = await service.hash('correct horse');

    await expect(service.verify(hash, 'correct horse')).resolves.toBe(true);
    await expect(service.verify(hash, 'wrong horse')).resolves.toBe(false);
  });

  it('should never match in verifyDummy', async () => {
    await expect(service.verifyDummy('correct horse')).resolves.toBe(false);
    await expect(service.verifyDummy('')).resolves.toBe(false);
  });
});
