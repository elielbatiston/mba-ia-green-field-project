import { ActionTokenType, UserActionToken } from './user-action-token.entity';
import { RefreshToken } from './refresh-token.entity';

describe('UserActionToken', () => {
  const now = new Date('2030-01-01T10:00:00.000Z');
  const HOUR_MS = 3_600_000;

  function build(overrides: Partial<{ ttlMs: number }> = {}) {
    return UserActionToken.create({
      userId: 'u1',
      type: ActionTokenType.EMAIL_CONFIRMATION,
      tokenHash: 'h',
      ttlMs: overrides.ttlMs ?? HOUR_MS,
      now,
    });
  }

  it('calcula a expiração a partir de now + ttl', () => {
    expect(build().expiresAt.getTime()).toBe(now.getTime() + HOUR_MS);
  });

  it('é utilizável antes da expiração e não consumido', () => {
    expect(build().isUsableAt(new Date(now.getTime() + HOUR_MS - 1))).toBe(
      true,
    );
  });

  it('deixa de ser utilizável exatamente na expiração', () => {
    expect(build().isUsableAt(new Date(now.getTime() + HOUR_MS))).toBe(false);
  });

  it('deixa de ser utilizável depois de consumido', () => {
    const token = build();
    token.consumedAt = now;

    expect(token.isUsableAt(now)).toBe(false);
  });
});

describe('RefreshToken', () => {
  const now = new Date('2030-01-01T10:00:00.000Z');
  const DAY_MS = 86_400_000;

  function build() {
    return RefreshToken.create({
      userId: 'u1',
      familyId: 'f1',
      tokenHash: 'h',
      ttlMs: DAY_MS,
      now,
    });
  }

  it('nasce ativo, com família informada e expiração calculada', () => {
    const token = build();

    expect(token.isRevoked()).toBe(false);
    expect(token.familyId).toBe('f1');
    expect(token.expiresAt.getTime()).toBe(now.getTime() + DAY_MS);
    expect(token.isActiveAt(now)).toBe(true);
  });

  it('fica inativo ao expirar', () => {
    expect(build().isActiveAt(new Date(now.getTime() + DAY_MS))).toBe(false);
  });

  it('fica inativo ao ser revogado, mesmo dentro da validade', () => {
    const token = build();
    token.revokedAt = now;

    expect(token.isRevoked()).toBe(true);
    expect(token.isActiveAt(now)).toBe(false);
  });
});
