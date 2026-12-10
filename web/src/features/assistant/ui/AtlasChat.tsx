import { useTranslation } from 'react-i18next';
import { ArrowDown } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Button, cn, Skeleton, StateFeedback } from '@/shared/ui';
import { useAtlasConversation, useConversationControls } from '../hooks/useAtlasConversation';
import { useAtlasMode } from '../hooks/useAtlasMode';
import { useAtlasSend, type AtlasDraft } from '../hooks/useAtlasSend';
import { getAtlasErrorKey, type AtlasErrorKey } from '../model/atlas-errors';
import type { ArchivedConversation as Archived, AtlasFocus } from '../model/atlas-types';
import { withoutRetriedFailures } from '../model/retried-turns';
import { ArchivedConversation } from './ArchivedConversation';
import { AtlasComposer } from './AtlasComposer';
import { AtlasEmptyState } from './AtlasEmptyState';
import { AtlasHeaderMenu } from './AtlasHeaderMenu';
import { AtlasReply, CompactionDivider, FailedReply, TravelerMessage } from './AtlasTurn';

export interface AtlasChatProps {
  tripId: string | null;
  title: string;
  subtitle?: string;
  /** Optional leading element rendered before the title, such as a back link. */
  headerLeading?: ReactNode;
  /** Extra header controls, such as closing the panel. */
  headerActions?: ReactNode;
  starters: string[];
  focus?: AtlasFocus;
  focusLabel?: string;
  onClearFocus?: () => void;
  onTripCreated?: (tripId: string) => void;
  onTripDeleted?: () => void;
  /** `page` centers a reading column; `panel` fills a narrow side column. */
  layout: 'page' | 'panel';
  className?: string;
}

type AtlasNotice = AtlasErrorKey | 'chat.compactedNotice' | 'chat.restartedNotice';

const NEAR_BOTTOM_PX = 80;

export function AtlasChat({
  tripId,
  title,
  subtitle,
  headerLeading,
  headerActions,
  starters,
  focus,
  focusLabel,
  onClearFocus,
  onTripCreated,
  onTripDeleted,
  layout,
  className,
}: AtlasChatProps) {
  const { t } = useTranslation('assistant');
  const {
    activeQuery,
    historyQuery,
    conversation,
    turns: history,
    compactedUntil,
  } = useAtlasConversation(tripId);
  const atlasMode = useAtlasMode();
  const { live, send, retry, dismiss } = useAtlasSend(tripId, conversation, atlasMode.mode);
  const turns = withoutRetriedFailures(history, live?.question);
  const { compact, restart } = useConversationControls(tripId, conversation?.id ?? null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [atBottom, setAtBottom] = useState(true);
  const [notice, setNotice] = useState<AtlasNotice | null>(null);
  const [archived, setArchived] = useState<Archived | null>(null);
  const [continuations, setContinuations] = useState<
    { conversationId: string; decisionId: string }[]
  >([]);
  const menuRef = useRef<HTMLButtonElement>(null);
  const replyStatus = useRef<HTMLParagraphElement>(null);

  const last = turns.at(-1);
  const busy = live?.status === 'streaming' || turns.some((turn) => turn.status === 'pending');
  const lastInteractive = !live && !busy && last?.status === 'completed' ? last.id : null;
  const asksQuestion =
    lastInteractive !== null && last?.blocks.some((block) => block.type === 'question');
  const lastCompacted = [...turns].reverse().find((turn) => turn.id <= compactedUntil)?.id;

  useEffect(() => {
    const next = continuations[0];
    if (!next || live || busy || archived || compact.isPending) return;
    setContinuations((current) => current.slice(1));
    if (next.conversationId === conversation?.id) void send({ afterDecisionId: next.decisionId });
  }, [archived, busy, compact.isPending, continuations, conversation?.id, live, send]);

  // Follow the reply as it streams, unless the traveler scrolled up to read; a hidden chat has no
  // height, so it catches up when the archive closes.
  useEffect(() => {
    const element = scrollRef.current;
    if (element && atBottom) element.scrollTop = element.scrollHeight;
  }, [turns.length, live?.answer, live?.status, atBottom, archived]);

  // Asking Atlas from the itinerary is about the active conversation, so leave the archive.
  useEffect(() => {
    setArchived(null);
  }, [focus?.date, focus?.activityId]);

  function handleSend(draft: AtlasDraft) {
    setNotice(null);
    setContinuations((current) => (current.length ? [] : current));
    if (draft.choice) replyStatus.current?.focus({ preventScroll: true });
    void send({ ...draft, ...(focus ? { focus } : {}) });
  }

  function scrollToEnd() {
    const element = scrollRef.current;
    if (element) element.scrollTo({ top: element.scrollHeight, behavior: 'smooth' });
  }

  const column = layout === 'page' ? 'mx-auto w-full max-w-3xl' : 'w-full';
  const isEmpty = !historyQuery.isLoading && turns.length === 0 && !live;

  return (
    <div className={cn('flex min-h-0 flex-col', className)}>
      <header className="flex items-center gap-2 border-b border-border-subtle px-4 py-2">
        {headerLeading}
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-display text-lg font-semibold text-text-primary">{title}</h2>
          {subtitle ? <p className="truncate text-xs text-text-secondary">{subtitle}</p> : null}
        </div>
        {
          <AtlasHeaderMenu
            tripId={tripId}
            triggerRef={menuRef}
            onOpenArchived={setArchived}
            conversationId={archived ? null : (conversation?.id ?? null)}
            canCompact={
              !archived && Boolean(conversation) && turns.length > 0 && !busy && !compact.isPending
            }
            canRestart={!archived && Boolean(conversation) && !busy}
            isRestarting={restart.isPending}
            onCompact={() =>
              compact.mutate(undefined, {
                onSuccess: () => setNotice('chat.compactedNotice'),
                onError: (error) => setNotice(getAtlasErrorKey(error)),
              })
            }
            onRestart={() =>
              restart.mutate(undefined, {
                onSuccess: () => {
                  dismiss();
                  setNotice('chat.restartedNotice');
                },
                onError: (error) => setNotice(getAtlasErrorKey(error)),
              })
            }
          />
        }
        {headerActions}
      </header>

      {archived ? (
        <ArchivedConversation
          key={archived.id}
          conversation={archived}
          tripId={tripId}
          column={column}
          onBack={() => {
            setArchived(null);
            menuRef.current?.focus();
          }}
        />
      ) : null}
      {/* Stays mounted while an archive is read, so the draft and the live reply survive. */}
      <div hidden={Boolean(archived)} className="flex min-h-0 flex-1 flex-col">
        <div className="relative min-h-0 flex-1">
          <div
            ref={scrollRef}
            onScroll={(event) => {
              const element = event.currentTarget;
              setAtBottom(
                element.scrollHeight - element.scrollTop - element.clientHeight < NEAR_BOTTOM_PX,
              );
            }}
            className="relative h-full overflow-y-auto overscroll-contain px-4 py-4"
          >
            <div className={cn(column, 'space-y-6')}>
              {activeQuery.isLoading || historyQuery.isLoading ? (
                <div className="space-y-4" role="status" aria-label={t('chat.loading')}>
                  <Skeleton className="ml-auto h-10 w-2/3 rounded-2xl" />
                  <Skeleton className="h-20 w-full rounded-xl" />
                </div>
              ) : activeQuery.isError || historyQuery.isError ? (
                <StateFeedback
                  variant="error"
                  title={t('chat.loadError')}
                  description={t(getAtlasErrorKey(activeQuery.error ?? historyQuery.error))}
                  actionLabel={t('controls.retry')}
                  onAction={() => {
                    void (activeQuery.isError ? activeQuery.refetch() : historyQuery.refetch());
                  }}
                />
              ) : isEmpty ? (
                <AtlasEmptyState
                  inTrip={Boolean(tripId)}
                  starters={starters}
                  onStart={(text) => handleSend({ text })}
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

              {conversation &&
                turns.map((turn) => (
                  <div key={turn.id} className="space-y-3">
                    <TravelerMessage question={turn.question} />
                    {turn.status === 'failed' ? (
                      <FailedReply message={t('chat.noReply')} />
                    ) : (
                      <AtlasReply
                        turnId={turn.id}
                        text={turn.answer}
                        blocks={turn.blocks}
                        streaming={turn.status === 'pending'}
                        interactive={turn.id === lastInteractive}
                        busy={Boolean(live) || busy}
                        conversationId={conversation.id}
                        tripId={tripId}
                        onAnswer={handleSend}
                        onTripCreated={onTripCreated}
                        onTripDeleted={onTripDeleted}
                        onProposalClosed={(decisionId) => {
                          setContinuations((current) => [
                            ...current,
                            { conversationId: conversation.id, decisionId },
                          ]);
                        }}
                      />
                    )}
                    {turn.id === lastCompacted ? <CompactionDivider /> : null}
                  </div>
                ))}

              {live ? (
                <div className="space-y-3">
                  <TravelerMessage question={live.question} />
                  {live.status === 'failed' ? (
                    <FailedReply
                      message={live.error ? t(live.error) : ''}
                      onRetry={live.terminal ? undefined : () => void retry()}
                    />
                  ) : (
                    <AtlasReply
                      turnId={0}
                      text={live.answer}
                      blocks={[]}
                      streaming
                      progress={live.progress}
                      showProgress={
                        Boolean(live.draft.afterDecisionId) && !live.answer.trim().includes('\n\n')
                      }
                      interactive={false}
                      conversationId={conversation?.id ?? ''}
                      tripId={tripId}
                      onAnswer={handleSend}
                    />
                  )}
                </div>
              ) : null}
            </div>
          </div>
          {!atBottom ? (
            <Button
              variant="secondary"
              size="icon"
              aria-label={t('chat.latestMessage')}
              onClick={scrollToEnd}
              className="absolute bottom-3 left-1/2 z-10 -translate-x-1/2 rounded-full shadow-lg"
            >
              <ArrowDown className="h-4 w-4" aria-hidden="true" />
            </Button>
          ) : null}
        </div>

        <div className="border-t border-border-subtle px-4 pb-4 pt-3">
          <div className={cn(column, 'space-y-2')}>
            <p
              ref={replyStatus}
              tabIndex={-1}
              role="status"
              aria-live="polite"
              className={notice ? 'text-xs text-text-secondary' : 'sr-only'}
            >
              {busy ? t('chat.responding') : notice && t(notice)}
            </p>
            <AtlasComposer
              disabled={busy || activeQuery.isLoading}
              placeholder={asksQuestion ? t('chat.replyPlaceholder') : t('chat.placeholder')}
              focusLabel={focusLabel}
              onClearFocus={onClearFocus}
              onSend={(text) => handleSend({ text })}
              modePicker={
                atlasMode.deepAvailable
                  ? { mode: atlasMode.mode, onChange: atlasMode.setMode }
                  : undefined
              }
            />
          </div>
        </div>
      </div>
    </div>
  );
}
