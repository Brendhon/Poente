import { z } from 'zod';

const runtimeConfigSchema = z.object({
  VITE_APP_URL: z
    .string()
    .trim()
    .pipe(z.url({ protocol: /^https?$/ })),
  VITE_API_BASE_URL: z
    .string()
    .trim()
    .pipe(z.url({ protocol: /^https?$/ })),
  VITE_GOOGLE_CLIENT_ID: z.string().trim().min(1),
});

export interface RuntimeConfig {
  appUrl: string;
  apiBaseUrl: string;
  googleClientId: string;
}

let cachedConfig: RuntimeConfig | null = null;

/** Validates build-time public environment variables and normalizes trailing slashes. */
export function parseRuntimeConfig(raw: Record<string, unknown>): RuntimeConfig {
  const result = runtimeConfigSchema.safeParse(raw);
  if (!result.success) {
    throw new Error(
      'Invalid build environment: VITE_APP_URL and VITE_API_BASE_URL must be valid HTTP(S) URLs and VITE_GOOGLE_CLIENT_ID must be a non-empty string.',
    );
  }
  return {
    appUrl: result.data.VITE_APP_URL.replace(/\/+$/, ''),
    apiBaseUrl: result.data.VITE_API_BASE_URL.replace(/\/+$/, ''),
    googleClientId: result.data.VITE_GOOGLE_CLIENT_ID,
  };
}

export function getRuntimeConfig(): RuntimeConfig {
  if (!cachedConfig) {
    cachedConfig = parseRuntimeConfig(import.meta.env);
  }
  return cachedConfig;
}
