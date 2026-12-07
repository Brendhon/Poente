import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarPlus, Clock, Copy, ExternalLink, LocateFixed, Share2 } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { readApiError } from '@/shared/api/error-reader';
import { getRuntimeConfig } from '@/shared/environment/runtime-config';
import { useUnsavedChangesGuard } from '@/shared/hooks/useUnsavedChangesGuard';
import { useActiveLocale } from '@/shared/i18n';
import { ROUTES } from '@/shared/routes/routes';
import {
  Button,
  Card,
  ConfirmDialog,
  Field,
  FormActions,
  Input,
  PageHeader,
  Skeleton,
  StateFeedback,
  UnsavedChangesDialog,
  buttonVariants,
} from '@/shared/ui';
import {
  configureTripCalendar,
  getTripCalendar,
  revokeTripCalendar,
  rotateTripCalendar,
  type TripCalendarStatus,
} from '../api/trip-calendar-api';
import type { TripDto } from '../api/trips-api';
import { useTripQuery } from '../hooks/useTripsQueries';
import {
  formatTimeZoneConversionExample,
  getCountryTimeZoneIds,
  getDeviceTimeZone,
  getTimeZoneOptions,
} from '../model/time-zones';
import { buildCalendarShareData, buildCalendarWebcalUrl } from '../model/trip-share-message';
import { TimeZoneCombobox } from '../ui/TimeZoneCombobox';

const googleCalendarUrl = 'https://calendar.google.com/calendar/r/settings/addbyurl';

type CalendarChange = { kind: 'configure'; timeZone: string } | { kind: 'rotate' | 'revoke' };

export function TripCalendarPage() {
  const { tripId = '' } = useParams();
  const [searchParams] = useSearchParams();
  const queryKey = ['trip-calendar', tripId];
  const calendar = useQuery({
    queryKey,
    queryFn: ({ signal }) => getTripCalendar(tripId, signal),
    refetchOnWindowFocus: 'always',
  });
  const tripQuery = useTripQuery(tripId);

  return (
    <section className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6">
      <title>
        {tripQuery.data
          ? `Agenda · ${tripQuery.data.name} · Poente`
          : 'Adicionar à agenda · Poente'}
      </title>
      <PageHeader
        title="Adicionar à agenda"
        description="Assine o roteiro para ver título, horário, local e notas de cada atividade no Google Calendar, Apple ou Outlook."
        back={{
          to: ROUTES.tripDetails(tripId, {
            view: searchParams.get('view') ?? undefined,
            day: searchParams.get('day') ?? undefined,
          }),
          label: 'Voltar ao roteiro',
        }}
      />
      {calendar.isPending ? (
        <Skeleton className="h-48 w-full" />
      ) : calendar.isError ? (
        <StateFeedback
          variant="error"
          title="Não foi possível carregar a agenda"
          onAction={() => void calendar.refetch()}
        />
      ) : (
        <CalendarSettings
          key={tripId}
          tripId={tripId}
          status={calendar.data}
          trip={tripQuery.data}
        />
      )}
    </section>
  );
}

function CalendarSettings({
  tripId,
  status,
  trip,
}: {
  tripId: string;
  status: TripCalendarStatus;
  trip?: TripDto;
}) {
  const queryClient = useQueryClient();
  const queryKey = ['trip-calendar', tripId];
  const [draftZone, setDraftZone] = useState<string | null>(null);
  const [zoneQuery, setZoneQuery] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<'rotate' | 'revoke' | null>(null);
  const [feedback, setFeedback] = useState('');
  const [shareError, setShareError] = useState('');
  const zoneField = useRef<HTMLInputElement>(null);
  const linkField = useRef<HTMLInputElement>(null);

  const locale = useActiveLocale();
  const options = useMemo(
    () => getTimeZoneOptions(trip?.startDate, locale),
    [trip?.startDate, locale],
  );
  const supportedIds = useMemo(() => new Set(options.map((option) => option.id)), [options]);
  const countryZoneIds = useMemo(
    () => getCountryTimeZoneIds(trip?.country.code, supportedIds),
    [trip?.country.code, supportedIds],
  );
  const deviceZone = useMemo(() => getDeviceTimeZone(supportedIds), [supportedIds]);

  const savedZone = status.active ? status.timeZone : '';
  const suggestedZone = !status.active && countryZoneIds.length === 1 ? countryZoneIds[0] : '';
  const timeZone = draftZone ?? (status.active ? savedZone : suggestedZone);
  const isUsingSuggestion = !status.active && draftZone === null && Boolean(suggestedZone);
  const hasUnsavedChanges = draftZone !== null && draftZone.trim() !== savedZone;
  const canSubmit = status.active
    ? Boolean(timeZone.trim()) && timeZone.trim() !== savedZone
    : Boolean(timeZone.trim());

  const guard = useUnsavedChangesGuard({ isDirty: hasUnsavedChanges });
  const feedUrl = status.active ? `${getRuntimeConfig().apiBaseUrl}${status.feedPath}` : '';
  const webcalUrl = status.active ? buildCalendarWebcalUrl(feedUrl) : null;
  const shareData = buildCalendarShareData(feedUrl, trip?.name);
  const canNativeShare =
    status.active &&
    typeof navigator.share === 'function' &&
    (navigator.canShare?.(shareData) ?? true);

  const conversionExample = useMemo(
    () => formatTimeZoneConversionExample(timeZone, deviceZone, trip?.startDate),
    [timeZone, deviceZone, trip?.startDate],
  );

  const change = useMutation({
    mutationFn: async (action: CalendarChange): Promise<TripCalendarStatus> => {
      const generation = status.active ? status.generation : 'none';
      if (action.kind === 'configure')
        return configureTripCalendar(tripId, action.timeZone, generation);
      if (action.kind === 'rotate') return rotateTripCalendar(tripId, generation);
      await revokeTripCalendar(tripId, generation);
      return { active: false };
    },
    onMutate: async () => {
      setFeedback('');
      setShareError('');
      await queryClient.cancelQueries({ queryKey, exact: true });
    },
    onSuccess: async (nextStatus, action) => {
      await queryClient.cancelQueries({ queryKey, exact: true });
      queryClient.setQueryData(queryKey, nextStatus);
      setConfirmation(null);
      if (action.kind !== 'rotate') {
        setDraftZone(null);
        setZoneQuery(null);
      }
      if (action.kind === 'revoke') requestAnimationFrame(() => zoneField.current?.focus());
      setFeedback(
        action.kind === 'revoke'
          ? 'Link revogado.'
          : action.kind === 'rotate'
            ? 'Novo link gerado.'
            : status.active
              ? 'Fuso salvo.'
              : 'Link da agenda criado.',
      );
    },
    onError: async (error) => {
      const { code } = readApiError(error);
      if (code === 'INVALID_REQUEST') requestAnimationFrame(() => zoneField.current?.focus());
      if (code === 'CALENDAR_NOT_ACTIVE' || code === 'CALENDAR_CHANGED') {
        setConfirmation(null);
        await queryClient.invalidateQueries({ queryKey, exact: true });
        setFeedback('O link mudou em outra sessão. Confira o estado atualizado.');
        requestAnimationFrame(() => zoneField.current?.focus());
      }
    },
  });

  const errorCode = readApiError(change.error).code;
  const zoneError =
    change.isError && change.variables?.kind === 'configure' && errorCode === 'INVALID_REQUEST'
      ? 'Escolha um fuso horário válido na lista.'
      : undefined;
  const generalError =
    change.isError &&
    !zoneError &&
    errorCode !== 'CALENDAR_NOT_ACTIVE' &&
    errorCode !== 'CALENDAR_CHANGED';

  async function copyLink() {
    setShareError('');
    try {
      await navigator.clipboard.writeText(feedUrl);
      setFeedback('Link copiado.');
    } catch {
      linkField.current?.focus();
      linkField.current?.select();
      setFeedback('Link selecionado. Copie pelo teclado ou pelo menu do dispositivo.');
    }
  }

  async function shareFeedLink() {
    setShareError('');
    setFeedback('');
    try {
      await navigator.share(shareData);
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        setShareError('O menu de compartilhamento não abriu. Use Copiar link.');
      }
    }
  }

  return (
    <>
      <Card className="space-y-4 p-5 sm:p-6">
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            change.mutate({ kind: 'configure', timeZone: timeZone.trim() });
          }}
        >
          <Field
            label="Fuso horário do destino"
            hint="Escolha o fuso do lugar da viagem (onde os horários do roteiro acontecem). Sua agenda converte automaticamente para o fuso do seu dispositivo."
            error={zoneError}
            required
          >
            <TimeZoneCombobox
              inputRef={zoneField}
              options={options}
              countryZoneIds={countryZoneIds}
              countryName={trip?.country.name}
              value={timeZone}
              query={zoneQuery}
              disabled={change.isPending}
              onQueryChange={(nextQuery) => {
                setZoneQuery(nextQuery);
                setDraftZone(nextQuery);
                if (change.isError) change.reset();
              }}
              onSelect={(zoneId) => {
                setDraftZone(zoneId);
                setZoneQuery(null);
                if (change.isError) change.reset();
              }}
            />
          </Field>

          {isUsingSuggestion && trip?.country.name ? (
            <p className="text-xs text-text-secondary">
              Sugerido automaticamente para {trip.country.name}.
            </p>
          ) : null}

          {deviceZone && deviceZone !== timeZone.trim() ? (
            <div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-auto min-h-11 px-2.5 text-xs text-accent-text"
                disabled={change.isPending}
                leftIcon={<LocateFixed className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                onClick={() => {
                  setDraftZone(deviceZone);
                  setZoneQuery(null);
                  if (change.isError) change.reset();
                }}
              >
                Usar fuso deste dispositivo
              </Button>
            </div>
          ) : null}

          {conversionExample ? (
            <div className="flex items-start gap-2.5 rounded-lg border border-border-subtle bg-bg-elevated/60 px-3.5 py-2.5 text-xs leading-relaxed text-text-secondary">
              <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-text" aria-hidden="true" />
              <div className="space-y-1">
                <p className="text-text-primary">{conversionExample}</p>
                <p>
                  Usado em todas as atividades da viagem; se passar por mais de um fuso, escolha o
                  do destino principal.
                </p>
              </div>
            </div>
          ) : (
            <p className="text-xs leading-relaxed text-text-secondary">
              Usado em todas as atividades da viagem; se passar por mais de um fuso, escolha o do
              destino principal.
            </p>
          )}

          <FormActions>
            <Button
              type="submit"
              disabled={!canSubmit || change.isPending}
              isLoading={change.isPending && change.variables.kind === 'configure'}
              leftIcon={<CalendarPlus size={17} aria-hidden="true" />}
            >
              {status.active ? 'Salvar fuso' : 'Gerar link da agenda'}
            </Button>
          </FormActions>
        </form>
        {generalError && !confirmation && (
          <p role="alert" className="text-sm text-danger">
            Não foi possível atualizar a agenda. Tente novamente.
          </p>
        )}
      </Card>

      {status.active && (
        <Card className="min-w-0 space-y-4 p-5 sm:p-6">
          <h2 className="font-display text-lg font-semibold">Link de assinatura</h2>
          <Field
            label="Endereço da agenda"
            hint="Qualquer pessoa com este link pode ver títulos, horários, locais e notas das atividades."
          >
            <Input ref={linkField} value={feedUrl} readOnly />
          </Field>
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            {canNativeShare ? (
              <Button
                className="min-h-11"
                onClick={() => void shareFeedLink()}
                leftIcon={<Share2 size={17} aria-hidden="true" />}
              >
                Compartilhar link
              </Button>
            ) : null}
            <Button
              variant={canNativeShare ? 'secondary' : 'primary'}
              className="min-h-11"
              onClick={() => void copyLink()}
              leftIcon={<Copy size={17} aria-hidden="true" />}
            >
              Copiar link
            </Button>
            {webcalUrl ? (
              <a
                href={webcalUrl}
                className={buttonVariants({ variant: 'secondary', className: 'min-h-11' })}
              >
                <CalendarPlus size={17} aria-hidden="true" /> Assinar no app de agenda
              </a>
            ) : null}
            <a
              href={googleCalendarUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Abrir no Google Calendar (nova aba)"
              className={buttonVariants({ variant: 'ghost', className: 'min-h-11' })}
            >
              <ExternalLink size={17} aria-hidden="true" /> Abrir no Google Calendar
            </a>
          </div>
          <p className="text-sm leading-relaxed text-text-secondary">
            Na Apple e no Outlook, toque em <strong>Assinar no app de agenda</strong> ou assine pelo
            endereço. No Google Calendar pelo computador, cole o link em{' '}
            <strong>A partir do URL</strong>. O Google pode levar horas para atualizar.
          </p>
          {shareError ? (
            <p role="alert" className="text-sm text-danger">
              {shareError}
            </p>
          ) : null}
          <div className="flex flex-col flex-wrap gap-2 border-t border-border-subtle pt-3 sm:flex-row">
            {(['rotate', 'revoke'] as const).map((kind) => {
              const rotating = kind === 'rotate';
              const label = rotating ? 'Gerar novo link' : 'Revogar link';
              const description = rotating
                ? 'O link atual deixará de funcionar. Use o novo endereço para assinar a agenda novamente.'
                : 'O endereço atual deixará de funcionar para todas as pessoas e agendas que o usam.';
              return (
                <ConfirmDialog
                  key={kind}
                  open={confirmation === kind}
                  onOpenChange={(open) => {
                    change.reset();
                    setConfirmation(open ? kind : null);
                  }}
                  title={`${label}?`}
                  description={description}
                  confirmLabel={label}
                  trigger={
                    <Button variant="ghost" className="min-h-11" disabled={change.isPending}>
                      {label}
                    </Button>
                  }
                  isConfirming={change.isPending && change.variables.kind === kind}
                  onConfirm={() => change.mutate({ kind })}
                >
                  {confirmation === kind && generalError && (
                    <p role="alert" className="mt-3 text-sm text-danger">
                      Não foi possível atualizar o link. Tente novamente.
                    </p>
                  )}
                </ConfirmDialog>
              );
            })}
          </div>
        </Card>
      )}
      <p role="status" className="min-h-5 text-sm text-text-secondary">
        {feedback}
      </p>
      <UnsavedChangesDialog guard={guard} />
    </>
  );
}
