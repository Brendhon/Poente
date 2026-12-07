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
import { formatItineraryDayHeading } from '../model/itinerary-formatters';

interface ShareActivityMoveDialogProps {
  tripId: string;
  moves: SharedActivityMove[];
}

export function ShareActivityMoveDialog(props: ShareActivityMoveDialogProps) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <Button
          variant="secondary"
          className="min-h-11"
          leftIcon={<Share2 size={16} aria-hidden />}
        >
          Compartilhar alteração
        </Button>
      </Dialog.Trigger>
      {open ? <ShareActivityMoveContent {...props} /> : null}
    </Dialog.Root>
  );
}

function ShareActivityMoveContent({ tripId, moves }: ShareActivityMoveDialogProps) {
  const locale = useActiveLocale();
  const itinerary = useTripItineraryQuery(tripId);
  const [meetingPointId, setMeetingPointId] = useState('');
  const [feedback, setFeedback] = useState('');
  const [shareError, setShareError] = useState('');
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
      setFeedback('Alteração copiada.');
    } catch {
      preview.current?.focus();
      preview.current?.select();
      setFeedback('Selecione e copie a mensagem.');
    }
  }

  async function share() {
    setShareError('');
    setFeedback('');
    try {
      await navigator.share({ text });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        setShareError('O menu de compartilhamento não abriu. Use Copiar alteração.');
      }
    }
  }

  return (
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-40 bg-black/60 backdrop-blur-[2px]" />
      <Dialog.Content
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
              Compartilhar alteração
            </Dialog.Title>
            <Dialog.Description className="mt-1 text-sm text-text-secondary">
              Confira a mensagem antes de enviar ao grupo.
            </Dialog.Description>
          </div>
          <Dialog.Close asChild>
            <Button variant="ghost" size="icon" className="min-h-11 min-w-11" aria-label="Fechar">
              <X size={19} aria-hidden />
            </Button>
          </Dialog.Close>
        </header>

        <label className="grid min-w-0 gap-1.5 text-sm font-medium">
          Mensagem
          <textarea
            ref={preview}
            readOnly
            rows={Math.min(7, moves.length + (activity ? 5 : 3))}
            value={text}
            className="w-full resize-y rounded-lg border border-border-strong bg-bg-elevated p-3 text-sm leading-relaxed font-normal focus-visible:ring-2 focus-visible:ring-accent-text focus-visible:outline-none"
          />
        </label>

        {itinerary.isPending ? (
          <div role="status" aria-label="Carregando atividades para o ponto de encontro">
            <Skeleton className="h-11" />
          </div>
        ) : itinerary.isError && !itinerary.data ? (
          <div className="flex flex-wrap items-center gap-x-2 text-sm text-text-secondary">
            Não foi possível carregar os pontos de encontro.
            <Button variant="ghost" onClick={() => void itinerary.refetch()}>
              Tentar novamente
            </Button>
          </div>
        ) : groups.length ? (
          <Field label="Ponto de encontro (opcional)">
            <Select
              value={activity?.id ?? ''}
              onChange={(event) => {
                setMeetingPointId(event.target.value);
                setFeedback('');
                setShareError('');
              }}
            >
              <option value="">Sem ponto de encontro</option>
              {groups.map(({ date, activities }) => (
                <optgroup key={date} label={formatItineraryDayHeading(date, locale).fullLabel}>
                  {activities.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.startTime ? `${item.startTime} · ` : ''}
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
              Compartilhar
            </Button>
          ) : null}
          <Button
            variant={canShare ? 'secondary' : 'primary'}
            leftIcon={<Copy size={17} aria-hidden />}
            onClick={() => void copy()}
          >
            Copiar alteração
          </Button>
        </div>
        <p role="status" className="text-sm text-text-secondary empty:sr-only">
          {feedback}
        </p>
        {shareError ? (
          <p role="alert" className="text-sm text-danger">
            {shareError}
          </p>
        ) : null}
      </Dialog.Content>
    </Dialog.Portal>
  );
}
