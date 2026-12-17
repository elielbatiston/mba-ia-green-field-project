import { z } from "zod";

const clientEnvSchema = z.object({
  NEXT_PUBLIC_API_URL: z.url(),
});

/**
 * Browser-safe configuration. Each `NEXT_PUBLIC_*` must be read as a literal
 * `process.env.NAME` so `next build` inlines it into the client bundle.
 */
export const clientEnv = Object.freeze(
  clientEnvSchema.parse({
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
  }),
);
