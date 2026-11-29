import * as Dialog from '@radix-ui/react-dialog';
import { AlertTriangle, Info, X } from 'lucide-react';
import type { ReactNode, RefObject } from 'react';
import { Button, cn, Skeleton, StateFeedback } from '@/shared/ui';
import { useConversationUsage } from '../hooks/useAtlasConversation';
import { getAtlasErrorMessage } from '../model/atlas-errors';
import type { ConversationUsage } from '../model/atlas-types';
import {
  formatCostUsd,
  formatLatency,
  formatTokens,
  modelsByRole,
  totalTokens,
  turnLabel,
  turnNotice,
} from '../model/usage-view';

export interface ConversationDetailsDialogProps {
  conversationId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Opened from a menu item that unmounts, so focus goes back to the menu trigger instead. */
  returnFocusTo: RefObject<HTMLButtonElement | null>;
}

function Row({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="shrink-0 text-text-secondary">{term}</dt>
      <dd className="min-w-0 break-words text-right text-text-primary">{children}</dd>
    </div>
  );
}

function UsageDetails({ usage }: { usage: ConversationUsage }) {
  const { totals, turns } = usage;
  const models = modelsByRole(turns);
  return (
    <>
      <dl className="mt-4 space-y-2 rounded-xl border border-border-subtle bg-bg-elevated px-4 py-3 text-sm">
        {models.planning.length > 0 ? (
          <Row term="Modelo de planejamento">{models.planning.join(', ')}</Row>
        ) : null}
        {models.reply.length > 0 ? (
          <Row term="Modelo de resposta">{models.reply.join(', ')}</Row>
        ) : null}
        {models.compaction.length > 0 ? (
          <Row term="Modelo de compactação">{models.compaction.join(', ')}</Row>
        ) : null}
        <Row term="Tokens totais">
          {formatTokens(totalTokens(totals))}
          <span className="block text-xs text-text-secondary">
            {formatTokens(totals.inputTokens)} de entrada · {formatTokens(totals.outputTokens)} de
            saída
            {totals.reasoningTokens > 0
              ? ` · ${formatTokens(totals.reasoningTokens)} de raciocínio`
              : ''}
          </span>
        </Row>
        {totals.searches > 0 ? (
          <Row term="Pesquisas na web">{formatTokens(totals.searches)}</Row>
        ) : null}
        <Row term="Custo estimado">{formatCostUsd(totals.estimatedCostUsd)}</Row>
      </dl>
      <p className="mt-2 text-xs text-text-secondary">
        O custo é uma estimativa a partir de tarifas de referência, não uma cobrança.
      </p>

      <h3 className="mt-5 text-sm font-semibold text-text-primary">Respostas</h3>
      <ol className="mt-2 space-y-2">
        {turns.map((turn) => {
          const notice = turnNotice(turn);
          return (
            <li
              key={`${turn.messageId ?? 'c'}-${turn.createdAt}`}
              className="rounded-xl border border-border-subtle px-4 py-3 text-sm"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <span className="text-text-primary">{turnLabel(turn)}</span>
                <span className="text-text-secondary">
                  {turn.status === 'pending'
                    ? 'Em andamento'
                    : `${formatLatency(turn.latencyMs)} · ${formatCostUsd(turn.estimatedCostUsd)}`}
                </span>
              </div>
              {notice ? (
                <p
                  className={cn(
                    'mt-1.5 flex items-start gap-1.5',
                    notice.tone === 'failure' ? 'text-danger' : 'text-text-secondary',
                  )}
                >
                  {notice.tone === 'failure' ? (
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  )}
                  {notice.text}
                </p>
              ) : null}
            </li>
          );
        })}
      </ol>
    </>
  );
}

/** Models, tokens, estimated cost, latency per reply and plain-language failures. */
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
            O que o Atlas usou para responder nesta conversa.
          </Dialog.Description>

          {query.isPending ? (
            <div className="mt-4 space-y-3" role="status" aria-label="Carregando detalhes">
              <Skeleton className="h-28 w-full rounded-xl" />
              <Skeleton className="h-14 w-full rounded-xl" />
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
