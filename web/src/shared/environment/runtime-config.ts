import { z } from 'zod';

const runtimeConfigSchema = z.object({
  apiBaseUrl: z.string().url(),
  googleClientId: z.string().trim().min(1),
});

export type RuntimeConfig = z.infer<typeof runtimeConfigSchema>;

let cachedConfig: RuntimeConfig | null = null;

export function parseRuntimeConfig(raw: unknown): RuntimeConfig {
  const result = runtimeConfigSchema.safeParse(raw);
  if (!result.success) {
    throw new Error(
      'Invalid /environment.json: apiBaseUrl must be a valid URL and googleClientId must be a non-empty string.',
    );
  }
  return {
    apiBaseUrl: result.data.apiBaseUrl.replace(/\/+$/, ''),
    googleClientId: result.data.googleClientId,
  };
}

export async function loadRuntimeConfig(): Promise<RuntimeConfig> {
  const response = await fetch('/environment.json', { cache: 'no-store' });
  if (!response.ok) {
    throw new Error(`Failed to load /environment.json (HTTP ${response.status}).`);
  }
  const data: unknown = await response.json();
  cachedConfig = parseRuntimeConfig(data);
  return cachedConfig;
}

export function getRuntimeConfig(): RuntimeConfig {
  if (!cachedConfig) {
    throw new Error('Runtime configuration has not been loaded yet.');
  }
  return cachedConfig;
}
