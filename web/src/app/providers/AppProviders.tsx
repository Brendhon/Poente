import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { LocaleSync } from '@/shared/i18n';
import { ApiReadinessProvider } from '@/shared/providers';
import { AuthProvider } from '@/shared/session';
import { ApiWakeupOverlay } from '@/shared/ui';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
    },
  },
});

interface AppProvidersProps {
  children: ReactNode;
}

export function AppProviders({ children }: AppProvidersProps) {
  return (
    <QueryClientProvider client={queryClient}>
      <ApiReadinessProvider>
        <AuthProvider>
          <LocaleSync />
          {children}
        </AuthProvider>
        <ApiWakeupOverlay />
      </ApiReadinessProvider>
    </QueryClientProvider>
  );
}
