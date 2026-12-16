import createClient from "openapi-fetch";

import type { components, paths } from "./schema";

export type ApiErrorEnvelope = components["schemas"]["ApiErrorEnvelope"];

// Server-side code runs inside the next-frontend container and reaches the API
// by its Compose service name; the browser reaches it through the host port.
const baseUrl =
  typeof window === "undefined"
    ? process.env.API_INTERNAL_URL
    : process.env.NEXT_PUBLIC_API_URL;

export const apiClient = createClient<paths>({ baseUrl });
