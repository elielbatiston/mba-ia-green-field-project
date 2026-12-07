import { ArgumentsHost } from '@nestjs/common';
import { DomainError } from './domain-error';
import { DomainErrorFilter } from './domain-error.filter';

describe('DomainErrorFilter', () => {
  function createHost() {
    const json = jest.fn();
    const status = jest.fn().mockReturnValue({ json });
    const host = {
      switchToHttp: () => ({ getResponse: () => ({ status }) }),
    } as unknown as ArgumentsHost;
    return { host, status, json };
  }

  it('converte o erro de domínio em resposta HTTP com código estável', () => {
    const { host, status, json } = createHost();
    const error = new DomainError('MEU_CODIGO', 409, 'Mensagem amigável');

    new DomainErrorFilter().catch(error, host);

    expect(status).toHaveBeenCalledWith(409);
    expect(json).toHaveBeenCalledWith({
      statusCode: 409,
      code: 'MEU_CODIGO',
      message: 'Mensagem amigável',
    });
  });

  it('expõe o nome da classe concreta no erro', () => {
    class CustomError extends DomainError {
      constructor() {
        super('CUSTOM', 422, 'x');
      }
    }

    expect(new CustomError().name).toBe('CustomError');
    expect(new CustomError()).toBeInstanceOf(DomainError);
  });
});
