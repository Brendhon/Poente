import { useQuery } from '@tanstack/react-query';
import { Compass, MapPin, Sparkles } from 'lucide-react';
import { apiClient } from '@/shared/api/http-client';
import { getRuntimeConfig } from '@/shared/environment/runtime-config';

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

  const apiStatusLabel = healthQuery.isLoading
    ? 'Verificando API...'
    : healthQuery.isSuccess && healthQuery.data.status === 'UP'
      ? 'API online'
      : 'API indisponível localmente';

  return (
    <section className="flex flex-1 flex-col justify-center gap-8 py-6">
      <div className="max-w-2xl space-y-4">
        <div className="inline-flex items-center gap-2 rounded-full border border-slate-dark bg-slate-dark px-3 py-1 text-xs text-mist-gray">
          <span
            className={`h-2 w-2 rounded-full ${
              healthQuery.isSuccess && healthQuery.data.status === 'UP'
                ? 'bg-emerald-400'
                : 'bg-mist-gray'
            }`}
            aria-hidden="true"
          />
          <span>{apiStatusLabel}</span>
          <span className="text-mist-gray/70">({apiBaseUrl})</span>
        </div>

        <h1 className="text-3xl font-semibold tracking-tight text-parchment-white sm:text-4xl">
          Planeje suas viagens com clareza e apoio de IA.
        </h1>

        <p className="text-base leading-relaxed text-mist-gray">
          O Afora reúne roteiros dia a dia, busca de lugares, custos e um assistente conversacional
          em um único espaço pensado para o seu ritmo de viagem.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <article className="rounded-xl border border-slate-dark bg-slate-dark/70 p-5">
          <Compass className="mb-3 h-6 w-6 text-royal-purple" aria-hidden="true" />
          <h2 className="text-base font-medium text-parchment-white">Viagens e Roteiros</h2>
          <p className="mt-1 text-sm text-mist-gray">
            Organize viagens ativas, futuras e passadas com atividades agrupadas por dia.
          </p>
        </article>

        <article className="rounded-xl border border-slate-dark bg-slate-dark/70 p-5">
          <MapPin className="mb-3 h-6 w-6 text-royal-purple" aria-hidden="true" />
          <h2 className="text-base font-medium text-parchment-white">Lugares e Custos</h2>
          <p className="mt-1 text-sm text-mist-gray">
            Compare opções de hospedagem, passeios e transporte com total e valor por pessoa.
          </p>
        </article>

        <article className="rounded-xl border border-slate-dark bg-slate-dark/70 p-5">
          <Sparkles className="mb-3 h-6 w-6 text-royal-purple" aria-hidden="true" />
          <h2 className="text-base font-medium text-parchment-white">Assistente de IA</h2>
          <p className="mt-1 text-sm text-mist-gray">
            Chat em streaming para montar roteiros e propor ajustes sempre com sua confirmação.
          </p>
        </article>
      </div>
    </section>
  );
}
