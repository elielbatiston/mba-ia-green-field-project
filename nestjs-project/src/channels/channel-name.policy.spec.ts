import { ChannelNameUnavailableError } from './channels.errors';
import {
  CHANNEL_NAME_BASE_MAX_LENGTH,
  deriveChannelBaseName,
  resolveUniqueChannelName,
} from './channel-name.policy';

describe('deriveChannelBaseName', () => {
  it.each([
    ['ana@example.com', 'ana'],
    ['ana.silva@example.com', 'ana.silva'],
    ['Ana_Silva-99@example.com', 'ana_silva-99'],
    ['ana+news@example.com', 'ana'],
    ['ana+a+b@example.com', 'ana'],
    ['ana+@example.com', 'ana'],
  ])('deriva o nome base de %s como %s', (email, expected) => {
    expect(deriveChannelBaseName(email)).toBe(expected);
  });

  it('substitui caracteres fora de [a-z0-9._-] por hífen e colapsa sequências', () => {
    expect(deriveChannelBaseName('ana!!$maria@example.com')).toBe('ana-maria');
  });

  it('remove separadores nas pontas', () => {
    expect(deriveChannelBaseName('.-ana-.@example.com')).toBe('ana');
  });

  it('limita o tamanho do nome base', () => {
    const local = 'a'.repeat(100);
    const name = deriveChannelBaseName(`${local}@example.com`);

    expect(name).toHaveLength(CHANNEL_NAME_BASE_MAX_LENGTH);
  });

  it('usa o nome de fallback quando nada aproveitável sobra', () => {
    expect(deriveChannelBaseName('+@example.com')).toBe('canal');
    expect(deriveChannelBaseName('!!!@example.com')).toBe('canal');
  });

  it('trata string sem @ usando o valor inteiro', () => {
    expect(deriveChannelBaseName('semarroba')).toBe('semarroba');
  });
});

describe('resolveUniqueChannelName', () => {
  it('retorna o nome base quando está livre', async () => {
    const name = await resolveUniqueChannelName(
      'ana@example.com',
      async () => false,
    );

    expect(name).toBe('ana');
  });

  it('acrescenta sufixo numérico em caso de colisão', async () => {
    const taken = new Set(['ana', 'ana-2']);

    const name = await resolveUniqueChannelName(
      'ana@example.com',
      async (candidate) => taken.has(candidate),
    );

    expect(name).toBe('ana-3');
  });

  it('lança ChannelNameUnavailableError após esgotar as tentativas', async () => {
    await expect(
      resolveUniqueChannelName('ana@example.com', async () => true),
    ).rejects.toBeInstanceOf(ChannelNameUnavailableError);
  });
});
