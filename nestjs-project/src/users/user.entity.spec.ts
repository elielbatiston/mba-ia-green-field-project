import { User } from './user.entity';

describe('User', () => {
  const now = new Date('2030-01-01T10:00:00.000Z');
  const later = new Date('2030-01-02T10:00:00.000Z');

  it('é criado não confirmado, com id UUID e timestamps iguais', () => {
    const user = User.create({
      email: 'ana@example.com',
      passwordHash: 'hash',
      now,
    });

    expect(user.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(user.emailConfirmedAt).toBeNull();
    expect(user.isEmailConfirmed).toBe(false);
    expect(user.createdAt).toBe(now);
    expect(user.updatedAt).toBe(now);
  });

  it('gera ids distintos', () => {
    const a = User.create({ email: 'a@a.com', passwordHash: 'h', now });
    const b = User.create({ email: 'b@b.com', passwordHash: 'h', now });

    expect(a.id).not.toBe(b.id);
  });

  it('confirma o e-mail uma única vez', () => {
    const user = User.create({
      email: 'ana@example.com',
      passwordHash: 'hash',
      now,
    });

    user.confirmEmail(now);
    user.confirmEmail(later);

    expect(user.isEmailConfirmed).toBe(true);
    expect(user.emailConfirmedAt).toBe(now);
    expect(user.updatedAt).toBe(now);
  });

  it('troca o hash da senha e atualiza updatedAt', () => {
    const user = User.create({
      email: 'ana@example.com',
      passwordHash: 'old',
      now,
    });

    user.changePasswordHash('new', later);

    expect(user.passwordHash).toBe('new');
    expect(user.updatedAt).toBe(later);
    expect(user.createdAt).toBe(now);
  });
});
