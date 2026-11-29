export const atlasKeys = {
  all: ['atlas'] as const,
  modes: () => [...atlasKeys.all, 'modes'] as const,
  active: (tripId: string | null) => [...atlasKeys.all, 'active', tripId ?? 'dashboard'] as const,
  archived: (tripId: string | null) =>
    [...atlasKeys.all, 'archived', tripId ?? 'dashboard'] as const,
  history: (conversationId: string) => [...atlasKeys.all, 'history', conversationId] as const,
  usage: (conversationId: string) => [...atlasKeys.all, 'usage', conversationId] as const,
};
