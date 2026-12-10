import { useTranslation } from 'react-i18next';
import * as Dialog from '@radix-ui/react-dialog';
import { Copy, Share2, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { useActiveLocale } from '@/shared/i18n';
import { Button, Field, Select, Skeleton } from '@/shared/ui';
import { useTripItineraryQuery } from '../hooks/useActivitiesQueries';
import {
  formatActivityMoveSummary,
  getMeetingPointGroups,
  type SharedActivityMove,
} from '../model/activity-move-summary';
import type { AppLocale } from '@/shared/i18n/locales';
import { formatActivityTime, formatItineraryDayHeading } from '../model/itinerary-formatters';

interface ShareActivityMoveDialogProps {
  tripId: string;
  moves: SharedActivityMove[];
  locale?: AppLocale;
}

export function ShareActivityMoveDialog(props: ShareActivityMoveDialogProps) {
  const { t } = useTranslation('trips', { lng: props.locale });
  const [open, setOpen] = useState(false);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <Button
          lang={props.locale}
          variant="secondary"
          className="min-h-11"
          leftIcon={<Share2 size={16} aria-hidden />}
        >
          {t('move.share')}
        </Button>
      </Dialog.Trigger>
      {open ? <ShareActivityMoveContent {...props} /> : null}
    </Dialog.Root>
  );
}

function ShareActivityMoveContent({
  tripId,
  moves,
  locale: requestedLocale,
}: ShareActivityMoveDialogProps) {
  const activeLocale = useActiveLocale();
  const locale = requestedLocale ?? activeLocale;
  const { t } = useTranslation('trips', { lng: locale });
  const itinerary = useTripItineraryQuery(tripId);
  const [meetingPointId, setMeetingPointId] = useState('');
  const [feedback, setFeedback] = useState<'' | 'move.copied' | 'move.selectMessage'>('');
  const [shareError, setShareError] = useState<'' | 'move.shareError'>('');
  const heading = useRef<HTMLHeadingElement>(null);
  const preview = useRef<HTMLTextAreaElement>(null);
  const groups = getMeetingPointGroups(itinerary.data?.days ?? [], moves);
  const group = groups.find(({ activities }) => activities.some(({ id }) => id === meetingPointId));
  const activity = group?.activities.find(({ id }) => id === meetingPointId);
  const text = formatActivityMoveSummary(
    moves,
    group && activity ? { ...activity, date: group.date } : undefined,
    locale,
  );
  const canShare =
    typeof navigator.share === 'function' && (navigator.canShare?.({ text }) ?? true);

  async function copy() {
    setShareError('');
    setFeedback('');
    try {
      await navigator.clipboard.writeText(text);
      setFeedback('move.copied');
    } catch {
      preview.current?.focus();
      preview.current?.select();
      setFeedback('move.selectMessage');
    }
  }

  async function share() {
    setShareError('');
    setFeedback('');
    try {
      await navigator.share({ text });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        setShareError('move.shareError');
      }
    }
  }

  return (
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-40 bg-black/60 backdrop-blur-[2px]" />
      <Dialog.Content
        lang={requestedLocale}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          heading.current?.focus();
        }}
        className="fixed inset-x-0 bottom-0 z-40 grid max-h-[90dvh] grid-cols-1 gap-4 overflow-y-auto rounded-t-2xl border border-border-strong bg-bg-surface p-4 shadow-2xl outline-none sm:inset-auto sm:top-1/2 sm:left-1/2 sm:w-[calc(100%-2rem)] sm:max-w-lg sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:p-6"
      >
        <header className="flex items-start justify-between gap-2">
          <div>
            <Dialog.Title
              ref={heading}
              tabIndex={-1}
              className="font-display text-xl font-semibold"
            >
              {t('move.share')}
            </Dialog.Title>
            <Dialog.Description className="mt-1 text-sm text-text-secondary">
              {t('move.shareHint')}
            </Dialog.Description>
          </div>
          <Dialog.Close asChild>
            <Button
              variant="ghost"
              size="icon"
              className="min-h-11 min-w-11"
              aria-label={t('action.close')}
            >
              <X size={19} aria-hidden />
            </Button>
          </Dialog.Close>
        </header>

        <label className="grid min-w-0 gap-1.5 text-sm font-medium">
          {t('move.message')}
          <textarea
            ref={preview}
            readOnly
            rows={Math.min(7, moves.length + (activity ? 5 : 3))}
            value={text}
            className="w-full resize-y rounded-lg border border-border-strong bg-bg-elevated p-3 text-sm leading-relaxed font-normal focus-visible:ring-2 focus-visible:ring-accent-text focus-visible:outline-none"
          />
        </label>

        {itinerary.isPending ? (
          <div role="status" aria-label={t('move.loadingMeetingPoints')}>
            <Skeleton className="h-11" />
          </div>
        ) : itinerary.isError && !itinerary.data ? (
          <div className="flex flex-wrap items-center gap-x-2 text-sm text-text-secondary">
            {t('move.meetingPointsError')}
            <Button variant="ghost" onClick={() => void itinerary.refetch()}>
              {t('action.retry')}
            </Button>
          </div>
        ) : groups.length ? (
          <Field label={t('move.meetingPointOptional')}>
            <Select
              value={activity?.id ?? ''}
              onChange={(event) => {
                setMeetingPointId(event.target.value);
                setFeedback('');
                setShareError('');
              }}
            >
              <option value="">{t('move.noMeetingPoint')}</option>
              {groups.map(({ date, activities }) => (
                <optgroup key={date} label={formatItineraryDayHeading(date, locale).fullLabel}>
                  {activities.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.startTime ? `${formatActivityTime(item.startTime, locale)} · ` : ''}
                      {item.title}
                    </option>
                  ))}
                </optgroup>
              ))}
            </Select>
          </Field>
        ) : null}

        <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
          {canShare ? (
            <Button leftIcon={<Share2 size={17} aria-hidden />} onClick={() => void share()}>
              {t('action.share')}
            </Button>
          ) : null}
          <Button
            variant={canShare ? 'secondary' : 'primary'}
            leftIcon={<Copy size={17} aria-hidden />}
            onClick={() => void copy()}
          >
            {t('move.copy')}
          </Button>
        </div>
        <p role="status" className="text-sm text-text-secondary empty:sr-only">
          {feedback ? t(feedback) : null}
        </p>
        {shareError ? (
          <p role="alert" className="text-sm text-danger">
            {t(shareError)}
          </p>
        ) : null}
      </Dialog.Content>
    </Dialog.Portal>
  );
}
