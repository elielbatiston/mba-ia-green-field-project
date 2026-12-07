import { QueryFailedError } from 'typeorm';
import { getUniqueConstraintName } from './postgres-errors';

describe('getUniqueConstraintName', () => {
  it('retorna o nome da constraint em violação de unicidade (23505)', () => {
    const error = new QueryFailedError('INSERT', [], {
      code: '23505',
      constraint: 'uq_users_email',
    } as unknown as Error);

    expect(getUniqueConstraintName(error)).toBe('uq_users_email');
  });

  it('retorna undefined para outros códigos de erro do Postgres', () => {
    const error = new QueryFailedError('INSERT', [], {
      code: '23503',
      constraint: 'fk',
    } as unknown as Error);

    expect(getUniqueConstraintName(error)).toBeUndefined();
  });

  it('retorna undefined quando não é QueryFailedError', () => {
    expect(getUniqueConstraintName(new Error('boom'))).toBeUndefined();
    expect(getUniqueConstraintName('texto')).toBeUndefined();
  });

  it('retorna undefined quando o driver não informa constraint', () => {
    const error = new QueryFailedError('INSERT', [], {
      code: '23505',
    } as unknown as Error);

    expect(getUniqueConstraintName(error)).toBeUndefined();
  });
});
