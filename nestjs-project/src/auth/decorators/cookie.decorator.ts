import { createParamDecorator, ExecutionContext } from '@nestjs/common';

/** Lê um cookie da requisição (requer `cookie-parser` registrado). */
export const Cookie = createParamDecorator(
  (name: string, context: ExecutionContext): string | undefined => {
    const request = context.switchToHttp().getRequest<{
      cookies?: Record<string, string | undefined>;
    }>();
    return request.cookies?.[name];
  },
);
