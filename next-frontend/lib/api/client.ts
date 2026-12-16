import createClient from "openapi-fetch";

import type { components, paths } from "./schema";

export type ApiErrorEnvelope = components["schemas"]["ApiErrorEnvelope"];

export const apiClient = createClient<paths>({
  baseUrl: process.env.NEXT_PUBLIC_API_URL,
});
