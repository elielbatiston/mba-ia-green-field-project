/**
 * Erro de regra de negócio. Carrega um código estável e o status HTTP
 * correspondente, traduzidos pelo `DomainErrorFilter`.
 */
export class DomainError extends Error {
  constructor(
    readonly code: string,
    readonly httpStatus: number,
    message: string,
  ) {
    super(message);
    this.name = new.target.name;
  }
}
