import { z } from 'zod';

const runtimeConfigSchema = z.object({
  VITE_API_BASE_URL: z
    .string()
    .trim()
    .pipe(z.url({ protocol: /^https?$/ })),
  VITE_GOOGLE_CLIENT_ID: z.string().trim().min(1),
});

export interface RuntimeConfig {
  apiBaseUrl: string;
  googleClientId: string;
}

let cachedConfig: RuntimeConfig | null = null;

export function parseRuntimeConfig(raw: Record<string, unknown>): RuntimeConfig {
  const result = runtimeConfigSchema.safeParse(raw);
  if (!result.success) {
    throw new Error(
      'Invalid build environment: VITE_API_BASE_URL must be a valid URL and VITE_GOOGLE_CLIENT_ID must be a non-empty string.',
    );
  }
  return {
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
