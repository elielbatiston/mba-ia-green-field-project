// next-frontend/instrumentation.ts
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { getEnv } = await import("./lib/env/server");
    getEnv();
    await import("./lib/env/client");
  }
}
