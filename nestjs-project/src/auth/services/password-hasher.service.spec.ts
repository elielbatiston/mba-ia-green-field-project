import { PasswordHasher } from './password-hasher.service';

describe('PasswordHasher', () => {
  const hasher = new PasswordHasher();

  it('gera hash argon2id que não contém a senha em texto puro', async () => {
    const hash = await hasher.hash('Senha123');

    expect(hash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    expect(hash).not.toContain('Senha123');
  });

  it('gera hashes diferentes para a mesma senha (salt aleatório)', async () => {
    const [first, second] = await Promise.all([
      hasher.hash('Senha123'),
      hasher.hash('Senha123'),
    ]);

    expect(first).not.toBe(second);
  });

  it('verifica a senha correta e recusa a incorreta', async () => {
    const hash = await hasher.hash('Senha123');

    await expect(hasher.verify(hash, 'Senha123')).resolves.toBe(true);
    await expect(hasher.verify(hash, 'senha123')).resolves.toBe(false);
  });

  it('retorna false para hash malformado em vez de lançar', async () => {
    await expect(hasher.verify('nao-e-um-hash', 'qualquer')).resolves.toBe(
      false,
    );
  });

  it('fornece um hash placeholder válido, usado para equalizar o tempo de login', async () => {
    const placeholder = await hasher.placeholderHash();

    expect(placeholder).toMatch(/^\$argon2id\$/);
    await expect(hasher.verify(placeholder, 'qualquer-coisa')).resolves.toBe(
      false,
    );
  });
});
