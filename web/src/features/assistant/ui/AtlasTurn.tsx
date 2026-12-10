import { useTranslation } from 'react-i18next';
import { AlertCircle, RotateCcw } from 'lucide-react';
import { useActiveLocale } from '@/shared/i18n';
import { Button } from '@/shared/ui';
import type { AtlasDraft } from '../hooks/useAtlasSend';
import type { ReplyBlock } from '../model/atlas-types';
import { readChoiceMessage } from '../model/choice-message';
import { type AtlasProgress, progressLabel } from '../model/progress-label';
import { readableDates } from '../model/proposal-view';
import { AtlasMarkdown } from './AtlasMarkdown';
import { LodgingDeck } from './LodgingDeck';
import { OptionsDeck } from './OptionsDeck';
import { ProposalCard } from './ProposalCard';
import { QuestionBlock } from './QuestionBlock';
import { SourcesBlock } from './SourcesBlock';

export function TravelerMessage({ question }: { question: string }) {
  const { t } = useTranslation(['assistant', 'common']);
  const locale = useActiveLocale();
  if (!question) return null;
  const choice = readChoiceMessage(question);
  return (
    <div className="flex justify-end">
      <div className="max-w-[85%] rounded-2xl rounded-br-md bg-bg-elevated px-4 py-2.5 text-sm leading-relaxed text-text-primary">
        {choice ? (
          <>
            <span className="text-xs text-text-secondary">{t('chat.picked')} </span>
            <span className="whitespace-pre-line break-words">
              {choice.moreOptions
                ? `${t('options.more')}${choice.note ?? ''}`
                : choice.refreshLodging
                  ? t('common:lodging.refresh')
                  : readableDates(choice.labels, locale)}
            </span>
          </>
        ) : (
          <span className="whitespace-pre-line break-words">{question}</span>
        )}
      </div>
    </div>
  );
}

export interface AtlasReplyProps {
  turnId: number;
  text: string | null;
  blocks: ReplyBlock[];
  streaming?: boolean;
  /** What the server reported it is doing while no text has streamed yet. */
  progress?: AtlasProgress;
  showProgress?: boolean;
  busy?: boolean;
  /** Only the latest reply's question and options still accept an answer. */
  interactive: boolean;
  /** An archived conversation: proposals show their final state and take no decision. */
  readOnly?: boolean;
  conversationId: string;
  tripId: string | null;
  onAnswer: (draft: AtlasDraft) => void;
  onTripCreated?: (tripId: string) => void;
  onTripDeleted?: () => void;
  onProposalClosed?: (decisionId: string) => void;
}

export function AtlasReply({
  turnId,
  text,
  blocks,
  streaming = false,
  progress,
  showProgress,
  busy = false,
  interactive,
  readOnly = false,
  conversationId,
  tripId,
  onAnswer,
  onTripCreated,
  onTripDeleted,
  onProposalClosed,
}: AtlasReplyProps) {
  const { t } = useTranslation('assistant');
  return (
    <div className="space-y-3">
      {text ? (
        <div className="break-words text-sm leading-relaxed text-text-primary">
          <AtlasMarkdown text={text} />
        </div>
      ) : null}
      {streaming && (!text || showProgress) ? (
        <p className="flex items-center gap-2 text-sm text-text-secondary">
          <span
            className="h-2 w-2 animate-pulse rounded-full bg-accent-text motion-reduce:animate-none"
            aria-hidden="true"
          />
          {progressLabel(progress, t)}
        </p>
      ) : null}
      {blocks.map((block, index) => {
        // Atlas often repeats its reply as the block's lead-in; show that sentence once.
        if (
          (block.type === 'question' || block.type === 'options') &&
          block.text &&
          (block.text.trim() === text?.trim() || text?.trim().endsWith(`\n\n${block.text.trim()}`))
        ) {
          block = { ...block, text: '' };
        }
        switch (block.type) {
          case 'question':
            return (
              <QuestionBlock
                key={index}
                block={block}
                turnId={turnId}
                interactive={interactive}
                onAnswer={onAnswer}
              />
            );
          case 'options':
            return (
              <OptionsDeck
                key={index}
                block={block}
                turnId={turnId}
                interactive={interactive}
                onAnswer={onAnswer}
              />
            );
          case 'proposal':
            return (
              <ProposalCard
                key={block.id}
                card={block}
                conversationId={conversationId}
                tripId={tripId}
                readOnly={readOnly}
                onTripCreated={onTripCreated}
                onTripDeleted={onTripDeleted}
                onProposalClosed={onProposalClosed}
              />
            );
          case 'lodging':
            return (
              <LodgingDeck
                key={index}
                block={block}
                turnId={turnId}
                current={interactive}
                busy={busy}
                readOnly={readOnly}
                onAnswer={onAnswer}
              />
            );
          case 'sources':
            return <SourcesBlock key={index} block={block} />;
          default:
            return null;
        }
      })}
    </div>
  );
}

export interface FailedReplyProps {
  message: string;
  onRetry?: () => void;
  /** A failure read back later, not one that just happened: no screen-reader alert. */
  past?: boolean;
}

export function FailedReply({ message, onRetry, past = false }: FailedReplyProps) {
  const { t } = useTranslation('assistant');
  return (
    <div
      role={past ? undefined : 'alert'}
      className="flex flex-wrap items-center gap-3 rounded-xl border border-danger/40 bg-danger-soft px-4 py-3 text-sm text-danger"
    >
      <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span className="min-w-0 flex-1">{message}</span>
      {onRetry ? (
        <Button
          variant="secondary"
          size="sm"
          leftIcon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
          onClick={onRetry}
        >
          {t('controls.retry')}
        </Button>
      ) : null}
    </div>
  );
}

export function CompactionDivider() {
  const { t } = useTranslation('assistant');
  return (
    <div
      role="separator"
      aria-label={t('chat.compactedContext')}
      className="flex items-center gap-3 py-1"
    >
      <span className="h-px flex-1 bg-border-subtle" aria-hidden="true" />
      <span className="text-xs text-text-secondary">{t('chat.compactedDivider')}</span>
      <span className="h-px flex-1 bg-border-subtle" aria-hidden="true" />
    </div>
  );
}
