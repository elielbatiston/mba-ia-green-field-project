import "server-only";

import { z } from "zod";

const serverEnvSchema = z.object({
  API_INTERNAL_URL: z.url(),
  API_MOCK: z.stringbool().default(false),
});

type ServerEnv = z.infer<typeof serverEnvSchema>;

let cached: Readonly<ServerEnv> | undefined;

/**
 * Validates the server environment once and memoizes the result. The only
 * entry point to server-side configuration values.
 */
export function getEnv(): Readonly<ServerEnv> {
  if (!cached) {
    const result = serverEnvSchema.safeParse(process.env);
    if (!result.success) {
      // Keys and rule codes only: values may be secrets.
      const problems = result.error.issues.map(
        ({ path, code }) => `${path.join(".")} (${code})`,
      );
      throw new Error(
        `Invalid environment configuration: ${problems.join(", ")}`,
      );
    }
    cached = Object.freeze(result.data);
  }
  return cached;
}
