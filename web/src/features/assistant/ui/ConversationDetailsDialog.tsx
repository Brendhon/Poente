import * as Dialog from '@radix-ui/react-dialog';
import { Clock, Coins, Globe, MessageSquareText, Sparkles, X } from 'lucide-react';
import type { ReactNode, RefObject } from 'react';
import { useActiveLocale, type AppLocale } from '@/shared/i18n';
import { Button, Skeleton, StateFeedback } from '@/shared/ui';
import { useConversationUsage } from '../hooks/useAtlasConversation';
import { getAtlasErrorMessage } from '../model/atlas-errors';
import type { ConversationUsage } from '../model/atlas-types';
import {
  formatCostUsd,
  formatLatency,
  formatTokens,
  modelsByRole,
  summarizeTurns,
  totalTokens,
} from '../model/usage-view';

export interface ConversationDetailsDialogProps {
  conversationId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Opened from a menu item that unmounts, so focus goes back to the menu trigger instead. */
  returnFocusTo: RefObject<HTMLButtonElement | null>;
}

function StatCard({
  icon,
  label,
  value,
  note,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  note?: string;
}) {
  return (
    <div className="rounded-xl border border-border-subtle bg-bg-elevated px-3.5 py-3">
      <div className="flex items-center gap-1.5 text-xs text-text-secondary">
        {icon}
        <span>{label}</span>
      </div>
      <p className="mt-1 text-base font-semibold tabular-nums text-text-primary">{value}</p>
      {note ? <p className="mt-0.5 text-xs text-text-secondary">{note}</p> : null}
    </div>
  );
}

function TokenColumn({
  label,
  count,
  locale,
}: {
  label: string;
  count: number;
  locale: AppLocale;
}) {
  return (
    <div>
      <dt className="text-xs text-text-secondary">{label}</dt>
      <dd className="mt-0.5 text-sm font-medium tabular-nums text-text-primary">
        {formatTokens(count, locale)}
      </dd>
    </div>
  );
}

function ModelRow({ role, models }: { role: string; models: string[] }) {
  if (models.length === 0) return null;
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1.5">
      <dt className="shrink-0 text-text-secondary">{role}</dt>
      <dd className="flex flex-wrap justify-end gap-1.5">
        {models.map((model) => (
          <span
            key={model}
            className="whitespace-nowrap rounded-md border border-border-subtle bg-bg-surface px-2 py-0.5 font-mono text-xs text-text-primary"
          >
            {model}
          </span>
        ))}
      </dd>
    </div>
  );
}

function UsageDetails({ usage }: { usage: ConversationUsage }) {
  const locale = useActiveLocale();
  const { totals, turns } = usage;
  const models = modelsByRole(turns);
  const summary = summarizeTurns(turns);
  const hasModels =
    models.planning.length > 0 || models.reply.length > 0 || models.compaction.length > 0;
  const compactionNote =
    summary.compactionCount === 1
      ? '+ 1 compactação'
      : summary.compactionCount > 1
        ? `+ ${formatTokens(summary.compactionCount, locale)} compactações`
        : undefined;

  return (
    <>
      <div className="mt-4 grid grid-cols-2 gap-2.5">
        <StatCard
          icon={<MessageSquareText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
          label="Respostas"
          value={formatTokens(summary.replyCount, locale)}
          note={compactionNote}
        />
        {summary.averageLatencyMs !== null ? (
          <StatCard
            icon={<Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
            label="Tempo médio"
            value={formatLatency(summary.averageLatencyMs, locale)}
          />
        ) : null}
        {totals.searches > 0 ? (
          <StatCard
            icon={<Globe className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
            label="Pesquisas na web"
            value={formatTokens(totals.searches, locale)}
          />
        ) : null}
        {totals.estimatedCostUsd !== null ? (
          <StatCard
            icon={<Coins className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
            label="Custo estimado"
            value={formatCostUsd(totals.estimatedCostUsd, locale)}
          />
        ) : null}
      </div>

      <section className="mt-3 rounded-xl border border-border-subtle bg-bg-elevated p-4">
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-sm text-text-secondary">
            <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
            Tokens
          </span>
          <span className="text-base font-semibold tabular-nums text-text-primary">
            {formatTokens(totalTokens(totals), locale)}
          </span>
        </div>
        <dl
          className={`mt-3 grid gap-2 border-t border-border-subtle pt-3 ${
            totals.reasoningTokens > 0 ? 'grid-cols-3' : 'grid-cols-2'
          }`}
        >
          <TokenColumn label="Entrada" count={totals.inputTokens} locale={locale} />
          <TokenColumn label="Saída" count={totals.outputTokens} locale={locale} />
          {totals.reasoningTokens > 0 ? (
            <TokenColumn label="Raciocínio" count={totals.reasoningTokens} locale={locale} />
          ) : null}
        </dl>
      </section>

      {hasModels ? (
        <section className="mt-3 rounded-xl border border-border-subtle bg-bg-elevated p-4">
          <h3 className="text-xs font-medium text-text-secondary">Modelos utilizados</h3>
          <dl className="mt-2.5 space-y-2 text-sm">
            <ModelRow role="Planejamento" models={models.planning} />
            <ModelRow role="Resposta" models={models.reply} />
            <ModelRow role="Compactação" models={models.compaction} />
          </dl>
        </section>
      ) : null}

      {totals.estimatedCostUsd !== null ? (
        <p className="mt-3 text-xs text-text-secondary">
          O custo é uma estimativa a partir de tarifas de referência, não uma cobrança.
        </p>
      ) : null}
    </>
  );
}

/** Conversation usage summary: replies, average latency, tokens, models and optional USD cost. */
export function ConversationDetailsDialog({
  conversationId,
  open,
  onOpenChange,
  returnFocusTo,
}: ConversationDetailsDialogProps) {
  const query = useConversationUsage(conversationId, open);
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/60 backdrop-blur-[2px]" />
        <Dialog.Content
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            returnFocusTo.current?.focus();
          }}
          className="fixed left-1/2 top-1/2 z-40 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-border-strong bg-bg-surface p-6 shadow-2xl focus:outline-none"
        >
          <div className="flex items-start justify-between gap-4">
            <Dialog.Title className="font-display text-lg font-semibold text-text-primary">
              Detalhes da conversa
            </Dialog.Title>
            <Dialog.Close asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Fechar"
                className="-mr-2 -mt-2 text-text-secondary hover:text-text-primary"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </Button>
            </Dialog.Close>
          </div>
          <Dialog.Description className="mt-2 text-sm leading-relaxed text-text-secondary">
            Resumo do uso do Atlas nesta conversa.
          </Dialog.Description>

          {query.isPending ? (
            <div className="mt-4 space-y-3" role="status" aria-label="Carregando detalhes">
              <div className="grid grid-cols-2 gap-2.5">
                <Skeleton className="h-16 w-full rounded-xl" />
                <Skeleton className="h-16 w-full rounded-xl" />
              </div>
              <Skeleton className="h-24 w-full rounded-xl" />
              <Skeleton className="h-24 w-full rounded-xl" />
            </div>
          ) : query.isError ? (
            <StateFeedback
              variant="error"
              className="mt-4"
              title="Não foi possível carregar os detalhes"
              description={getAtlasErrorMessage(query.error)}
              onAction={() => void query.refetch()}
            />
          ) : query.data.turns.length === 0 ? (
            <StateFeedback
              variant="empty"
              className="mt-4"
              title="Nenhum uso registrado ainda"
              description="Os detalhes aparecem depois da primeira resposta do Atlas."
            />
          ) : (
            <UsageDetails usage={query.data} />
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
