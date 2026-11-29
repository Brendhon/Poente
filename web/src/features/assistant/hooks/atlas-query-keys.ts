export const atlasKeys = {
  all: ['atlas'] as const,
  active: (tripId: string | null) => [...atlasKeys.all, 'active', tripId ?? 'dashboard'] as const,
  history: (conversationId: string) => [...atlasKeys.all, 'history', conversationId] as const,
};
