import { generateOpaqueToken, hashToken } from './tokens';

describe('generateOpaqueToken', () => {
  it('gera base64url de 32 bytes por padrão (43 caracteres)', () => {
    const token = generateOpaqueToken();

    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it('respeita o tamanho informado', () => {
    expect(generateOpaqueToken(48)).toHaveLength(64);
  });

  it('gera valores distintos a cada chamada', () => {
    const tokens = new Set(
      Array.from({ length: 200 }, () => generateOpaqueToken()),
    );

    expect(tokens.size).toBe(200);
  });
});

describe('hashToken', () => {
  it('produz SHA-256 hexadecimal determinístico de 64 caracteres', () => {
    const hash = hashToken('abc');

    expect(hash).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
    expect(hash).toHaveLength(64);
  });

  it('não expõe o token original e difere para tokens diferentes', () => {
    const token = generateOpaqueToken();

    expect(hashToken(token)).not.toContain(token);
    expect(hashToken(token)).not.toBe(hashToken(generateOpaqueToken()));
  });
});
