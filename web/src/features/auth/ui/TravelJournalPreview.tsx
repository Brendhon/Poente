import { BedDouble, Calendar, Compass, MapPin, Sparkles, Utensils } from 'lucide-react';
import { Badge } from '@/shared/ui';

export function TravelJournalPreview() {
  return (
    <div
      aria-hidden="true"
      className="poente-glass-surface poente-enter poente-enter-delay-2 rounded-2xl border border-[var(--color-border-subtle)] p-6 transition-transform duration-200 hover:-translate-y-0.5 motion-reduce:animate-none motion-reduce:transition-none"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-5">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--color-text-secondary)]">
            <MapPin className="h-3.5 w-3.5 text-[var(--color-accent-text)]" />
            <span>Lisboa, Portugal</span>
          </div>
          <p className="font-display mt-1 truncate text-lg font-semibold text-[var(--color-text-primary)]">
            Outono na Costa Atlântica
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-text-secondary)]">
            <Calendar className="h-3.5 w-3.5" />
            12–16 out
          </span>
          <Badge variant="info">Ativa</Badge>
        </div>
      </div>

      <div className="space-y-3 border-t border-[var(--color-border-subtle)] pt-5">
        <div className="flex items-center gap-3 rounded-xl border border-[var(--color-category-accommodation)]/20 bg-[var(--color-category-accommodation-soft)] px-3.5 py-3">
          <BedDouble className="h-4 w-4 shrink-0 text-[var(--color-category-accommodation)]" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium text-[var(--color-category-accommodation)]">
              Acomodação · 4 noites
            </p>
            <p className="truncate text-sm font-medium text-[var(--color-text-primary)]">
              Hotel Alma — Baixa Chiado
            </p>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex items-start gap-3 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-elevated)]/75 p-3.5">
            <Compass className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-category-leisure)]" />
            <div className="min-w-0">
              <p className="text-xs font-medium text-[var(--color-category-leisure)]">
                09:30 · Lazer
              </p>
              <p className="mt-0.5 truncate text-sm font-medium text-[var(--color-text-primary)]">
                Miradouro de Santa Luzia
              </p>
              <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">Alfama · 1h30</p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-elevated)]/75 p-3.5">
            <Utensils className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-category-food)]" />
            <div className="min-w-0">
              <p className="text-xs font-medium text-[var(--color-category-food)]">
                13:00 · Alimentação
              </p>
              <p className="mt-0.5 truncate text-sm font-medium text-[var(--color-text-primary)]">
                Time Out Market
              </p>
              <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">Cais do Sodré</p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--color-accent-text)]/20 bg-[var(--color-accent-soft)] px-3.5 py-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <Sparkles className="h-4 w-4 shrink-0 text-[var(--color-accent-text)]" />
            <p className="truncate text-xs font-medium text-[var(--color-text-primary)]">
              Assistente IA propôs 2 ajustes para o Dia 2
            </p>
          </div>
          <span className="shrink-0 text-xs font-medium text-[var(--color-accent-text)]">
            Revisar
          </span>
        </div>
      </div>
    </div>
  );
}
