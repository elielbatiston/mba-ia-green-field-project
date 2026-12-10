import { ArgumentsHost } from '@nestjs/common';

interface MockResponse {
  headers: Record<string, string>;
  statusCode: number;
  body: unknown;
  setHeader(name: string, value: string): void;
  status(code: number): MockResponse;
  json(body: unknown): MockResponse;
}

/** Minimal HTTP ArgumentsHost with a recording response, for filter specs. */
export function createMockArgumentsHost() {
  const response: MockResponse = {
    headers: {},
    statusCode: 0,
    body: undefined,
    setHeader(name, value) {
      response.headers[name] = value;
    },
    status(code) {
      response.statusCode = code;
      return response;
    },
    json(body) {
      response.body = body;
      return response;
    },
  };
  const host = {
    switchToHttp: () => ({ getResponse: () => response }),
  } as unknown as ArgumentsHost;
  return { host, response };
}
