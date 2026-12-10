import { useTranslation } from 'react-i18next';
import { Archive, ArrowLeft } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useActiveLocale } from '@/shared/i18n';
import { Button, cn, Skeleton, StateFeedback } from '@/shared/ui';
import { useConversationHistory } from '../hooks/useAtlasConversation';
import { formatArchivedAt } from '../model/archived-view';
import { getAtlasErrorKey } from '../model/atlas-errors';
import type { ArchivedConversation as Archived } from '../model/atlas-types';
import { withoutRetriedFailures } from '../model/retried-turns';
import { AtlasReply, CompactionDivider, FailedReply, TravelerMessage } from './AtlasTurn';

export interface ArchivedConversationProps {
  conversation: Archived;
  tripId: string | null;
  /** Centered reading column (`page`) or full width (`panel`), as in the active chat. */
  column: string;
  onBack: () => void;
}

const noAnswer = () => undefined;

/** The full history of an archived conversation; the API refuses new messages and decisions. */
export function ArchivedConversation({
  conversation,
  tripId,
  column,
  onBack,
}: ArchivedConversationProps) {
  const { t } = useTranslation('assistant');
  const locale = useActiveLocale();
  const { historyQuery, turns: history, compactedUntil } = useConversationHistory(conversation.id);
  const turns = withoutRetriedFailures(history);
  const scrollRef = useRef<HTMLDivElement>(null);
  const loaded = !historyQuery.isPending;
  const lastCompacted = [...turns].reverse().find((turn) => turn.id <= compactedUntil)?.id;

  // Open at the latest turn, like the active chat.
  useEffect(() => {
    const element = scrollRef.current;
    if (element && loaded) element.scrollTop = element.scrollHeight;
  }, [loaded]);

  return (
    <>
      <div className="border-b border-border-subtle bg-bg-elevated/60 px-4 py-2.5">
        <div className={cn(column, 'flex items-start gap-2 text-sm')}>
          <Archive className="mt-0.5 h-4 w-4 shrink-0 text-text-secondary" aria-hidden="true" />
          <p className="min-w-0">
            <span className="font-medium text-text-primary">{t('archive.archived')}</span>
            <span className="text-text-secondary">
              {' '}
              · {formatArchivedAt(conversation.updatedAt, locale)}
            </span>
            <span className="block text-xs text-text-secondary">{t('archive.readOnly')}</span>
          </p>
        </div>
      </div>

      <div
        ref={scrollRef}
        className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4"
      >
        <div className={cn(column, 'space-y-6')}>
          {historyQuery.isPending ? (
            <div className="space-y-4" role="status" aria-label={t('chat.loading')}>
              <Skeleton className="ml-auto h-10 w-2/3 rounded-2xl" />
              <Skeleton className="h-20 w-full rounded-xl" />
            </div>
          ) : historyQuery.isError ? (
            <StateFeedback
              variant="error"
              title={t('chat.loadError')}
              description={t(getAtlasErrorKey(historyQuery.error))}
              actionLabel={t('controls.retry')}
              onAction={() => void historyQuery.refetch()}
            />
          ) : null}

          {historyQuery.hasNextPage ? (
            <div className="flex justify-center">
              <Button
                variant="ghost"
                size="sm"
                isLoading={historyQuery.isFetchingNextPage}
                onClick={() => void historyQuery.fetchNextPage()}
              >
                {t('chat.previousMessages')}
              </Button>
            </div>
          ) : null}

          {turns.map((turn) => (
            <div key={turn.id} className="space-y-3">
              <TravelerMessage question={turn.question} />
              {turn.status === 'failed' ? (
                <FailedReply message={t('chat.noReply')} past />
              ) : (
                <AtlasReply
                  turnId={turn.id}
                  text={turn.answer}
                  blocks={turn.blocks}
                  streaming={turn.status === 'pending'}
                  interactive={false}
                  readOnly
                  conversationId={conversation.id}
                  tripId={tripId}
                  onAnswer={noAnswer}
                />
              )}
              {turn.id === lastCompacted ? <CompactionDivider /> : null}
            </div>
          ))}
        </div>
      </div>

      <div className="border-t border-border-subtle px-4 pb-4 pt-3">
        <div className={cn(column, 'flex justify-center')}>
          <Button
            variant="secondary"
            leftIcon={<ArrowLeft className="h-4 w-4" aria-hidden="true" />}
            onClick={onBack}
          >
            {t('archive.back')}
          </Button>
        </div>
      </div>
    </>
  );
}
