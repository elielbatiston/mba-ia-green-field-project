export const CLOCK = Symbol('CLOCK');

/** Abstração do relógio do sistema, para tornar expiração de tokens testável. */
export interface Clock {
  now(): Date;
}

export class SystemClock implements Clock {
  now(): Date {
    return new Date();
  }
}
