import { useQuery } from '@tanstack/react-query';
import { Compass, MapPin, Sparkles } from 'lucide-react';
import { apiClient } from '@/shared/api/http-client';
import { getRuntimeConfig } from '@/shared/environment/runtime-config';
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Skeleton,
} from '@/shared/ui';

interface HealthResponse {
  status?: string;
}

async function fetchApiHealth(): Promise<HealthResponse> {
  const { data } = await apiClient.get<HealthResponse>('/actuator/health');
  return data;
}

export function HomePage() {
  const { apiBaseUrl } = getRuntimeConfig();
  const healthQuery = useQuery({
    queryKey: ['api-health'],
    queryFn: fetchApiHealth,
    retry: false,
  });

  const isOnline = healthQuery.isSuccess && healthQuery.data.status === 'UP';

  return (
    <section className="flex flex-1 flex-col justify-center gap-8 py-6">
      <div className="max-w-2xl space-y-4">
        {healthQuery.isLoading ? (
          <Skeleton className="h-7 w-56 rounded-full" />
        ) : (
          <Badge variant={isOnline ? 'success' : 'neutral'} className="max-w-full">
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${
                isOnline ? 'bg-[var(--color-success)]' : 'bg-[var(--color-text-secondary)]'
              }`}
              aria-hidden="true"
            />
            <span className="truncate">
              {isOnline ? 'API online' : 'API indisponível localmente'} ({apiBaseUrl})
            </span>
          </Badge>
        )}

        <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--color-text-primary)] md:text-3xl">
          Planeje suas viagens com clareza e apoio de IA.
        </h1>

        <p className="text-sm leading-relaxed text-[var(--color-text-secondary)] md:text-base">
          O Poente reúne roteiros dia a dia, busca de lugares, custos e um assistente conversacional
          em um único espaço pensado para o seu ritmo de viagem.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader>
            <Compass className="mb-1 h-6 w-6 text-[var(--color-accent-text)]" aria-hidden="true" />
            <CardTitle as="h2">Viagens e Roteiros</CardTitle>
          </CardHeader>
          <CardContent className="pt-2">
            <CardDescription>
              Organize viagens ativas, futuras e passadas com atividades agrupadas por dia.
            </CardDescription>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <MapPin className="mb-1 h-6 w-6 text-[var(--color-accent-text)]" aria-hidden="true" />
            <CardTitle as="h2">Lugares e Custos</CardTitle>
          </CardHeader>
          <CardContent className="pt-2">
            <CardDescription>
              Compare opções de hospedagem, passeios e transporte com total e valor por pessoa.
            </CardDescription>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <Sparkles className="mb-1 h-6 w-6 text-[var(--color-accent-text)]" aria-hidden="true" />
            <CardTitle as="h2">Assistente de IA</CardTitle>
          </CardHeader>
          <CardContent className="pt-2">
            <CardDescription>
              Chat em streaming para montar roteiros e propor ajustes sempre com sua confirmação.
            </CardDescription>
          </CardContent>
        </Card>
      </div>
    </section>
  );
}
