import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, Share2 } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { readApiError } from '@/shared/api/error-reader';
import { ROUTES } from '@/shared/routes/routes';
import {
  Badge,
  Button,
  ChoiceMenu,
  ConfirmDialog,
  PageHeader,
  StateFeedback,
  buttonVariants,
} from '@/shared/ui';
import {
  enableTripSharing,
  getTripSharing,
  getTripSharingPreview,
  revokeTripSharing,
  type TravelerVisibility,
  type TripSharingSettings,
  type TripSharingStatus,
} from '../api/trip-sharing-api';
import { buildItineraryShareData, formatItineraryShareMessage } from '../model/trip-share-message';
import { SharedItineraryDocument, SharedItineraryLoading } from '../ui/SharedItineraryDocument';

export function TripSharingPage() {
  const { tripId = '' } = useParams();
  const [searchParams] = useSearchParams();
  const statusQuery = useQuery({
    queryKey: ['trip-sharing', tripId],
    queryFn: ({ signal }) => getTripSharing(tripId, signal),
    refetchOnWindowFocus: 'always',
  });

  return (
    <section className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6">
      {!statusQuery.isSuccess ? <title>Compartilhar roteiro · Poente</title> : null}
      <PageHeader
        title="Compartilhar roteiro"
        back={{
          to: ROUTES.tripDetails(tripId, {
            view: searchParams.get('view') ?? undefined,
            day: searchParams.get('day') ?? undefined,
          }),
          label: 'Voltar ao roteiro',
        }}
      />
      {statusQuery.isPending ? (
        <SharedItineraryLoading />
      ) : statusQuery.isError ? (
        <StateFeedback
          variant="error"
          title="Não foi possível carregar o compartilhamento"
          onAction={() => void statusQuery.refetch()}
        />
      ) : (
        <SharingSettings key={tripId} tripId={tripId} status={statusQuery.data} />
      )}
    </section>
  );
}

function SharingSettings({ tripId, status }: { tripId: string; status: TripSharingStatus }) {
  const [draftCosts, setDraftCosts] = useState<boolean | null>(null);
  const [draftTravelers, setDraftTravelers] = useState<TravelerVisibility | null>(null);
  const travelerVisibilityHint = useId();
  const [revokeOpen, setRevokeOpen] = useState(false);
  const [wasRevoked, setWasRevoked] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [shareError, setShareError] = useState('');
  const [copyFallback, setCopyFallback] = useState<'link' | 'message' | null>(null);
  const costsCheckbox = useRef<HTMLInputElement>(null);
  const sharingHeading = useRef<HTMLHeadingElement>(null);
  const copyField = useRef<HTMLInputElement>(null);
  const copyMessageField = useRef<HTMLTextAreaElement>(null);
  const includeCosts = draftCosts ?? status.includeCosts;
  const travelerVisibility = draftTravelers ?? status.travelerVisibility ?? 'none';
  const settings = { includeCosts, travelerVisibility };
  const hasUnsavedSettings =
    status.active &&
    (includeCosts !== status.includeCosts ||
      travelerVisibility !== (status.travelerVisibility ?? 'none'));
  const queryClient = useQueryClient();
  const preview = useQuery({
    queryKey: ['trip-sharing', tripId, 'preview', includeCosts, travelerVisibility],
    queryFn: ({ signal }) => getTripSharingPreview(tripId, settings, signal),
  });

  const changeSharing = useMutation({
    mutationFn: async (nextSettings: TripSharingSettings | null): Promise<TripSharingStatus> => {
      if (nextSettings !== null)
        return enableTripSharing(tripId, nextSettings, status.active ? status : undefined);
      if (status.active) await revokeTripSharing(tripId, status.token);
      return { active: false, includeCosts: false, travelerVisibility: 'none' };
    },
    onSuccess: (updated, nextSettings) => {
      queryClient.setQueryData(['trip-sharing', tripId], updated);
      setDraftCosts(null);
      setDraftTravelers(null);
      setRevokeOpen(false);
      setCopyFallback(null);
      setWasRevoked(nextSettings === null);
      requestAnimationFrame(() => {
        if (nextSettings === null || !status.active) sharingHeading.current?.focus();
        else costsCheckbox.current?.focus();
      });
      setFeedback(
        nextSettings === null
          ? 'Link desativado.'
          : status.active
            ? 'Visibilidade atualizada no mesmo link.'
            : 'Link ativado.',
      );
    },
    onError: async (error) => {
      if (readApiError(error).code !== 'TRIP_SHARING_CHANGED') return;
      setDraftCosts(null);
      setDraftTravelers(null);
      setRevokeOpen(false);
      setCopyFallback(null);
      setShareError('O compartilhamento mudou em outra sessão. Confira as opções atualizadas.');
      await queryClient.invalidateQueries({ queryKey: ['trip-sharing', tripId], exact: true });
      requestAnimationFrame(() => costsCheckbox.current?.focus());
    },
  });
  const sharingFailed =
    changeSharing.isError && readApiError(changeSharing.error).code !== 'TRIP_SHARING_CHANGED';

  const url = status.active
    ? new URL(`${ROUTES.sharedItinerary}#${status.token}`, window.location.origin).href
    : '';
  const shareData = buildItineraryShareData(url, preview.data);
  const shareMessage = formatItineraryShareMessage(url, preview.data);
  const nativeShare =
    status.active &&
    typeof navigator.share === 'function' &&
    (navigator.canShare?.(shareData) ?? true);

  async function copyLink() {
    setShareError('');
    setFeedback('');
    try {
      await navigator.clipboard.writeText(url);
      setCopyFallback(null);
      setFeedback('Link copiado.');
    } catch {
      setCopyFallback('link');
      setFeedback('Selecione e copie o endereço do link.');
      requestAnimationFrame(() => copyField.current?.focus());
    }
  }

  async function copyMessage() {
    setShareError('');
    setFeedback('');
    try {
      await navigator.clipboard.writeText(shareMessage);
      setCopyFallback(null);
      setFeedback('Mensagem com link copiada.');
    } catch {
      setCopyFallback('message');
      setFeedback('Selecione e copie a mensagem com o link.');
      requestAnimationFrame(() => copyMessageField.current?.focus());
    }
  }

  async function shareLink() {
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

  function save(nextSettings: TripSharingSettings | null) {
    setFeedback('');
    setShareError('');
    changeSharing.mutate(nextSettings);
  }

  return (
    <>
      <title>
        {preview.data
          ? `Compartilhar · ${preview.data.title} · Poente`
          : 'Compartilhar roteiro · Poente'}
      </title>
      <section
        aria-labelledby="sharing-heading"
        className="space-y-4 rounded-xl border border-border-subtle bg-bg-surface p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="sharing-heading"
            ref={sharingHeading}
            tabIndex={-1}
            className="font-display text-lg font-semibold"
          >
            Link do roteiro
          </h2>
          <Badge variant={status.active ? 'success' : 'neutral'}>
            {status.active ? 'Link ativo' : wasRevoked ? 'Link desativado' : 'Privado'}
          </Badge>
        </div>
        {status.active ? (
          <p className="text-sm text-text-secondary">
            Qualquer pessoa com o link pode consultar o roteiro atualizado.
          </p>
        ) : (
          <p className="text-sm text-text-secondary">
            Após a ativação, qualquer pessoa com o link poderá consultar o roteiro.
          </p>
        )}
        <label className="flex min-h-11 w-fit cursor-pointer items-center gap-3 text-sm font-medium">
          <input
            type="checkbox"
            ref={costsCheckbox}
            checked={includeCosts}
            disabled={changeSharing.isPending}
            onChange={(event) => {
              setDraftCosts(event.target.checked);
              setFeedback('');
              setCopyFallback(null);
              setShareError('');
              changeSharing.reset();
            }}
            className="size-5 shrink-0 accent-accent-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text"
          />
          Incluir estimativas de custo
        </label>
        <div className="max-w-sm space-y-1">
          <p className="text-sm font-medium">Viajantes no link</p>
          <ChoiceMenu
            label="Viajantes no link"
            value={travelerVisibility}
            descriptionId={travelerVisibilityHint}
            disabled={changeSharing.isPending}
            options={[
              { value: 'none', label: 'Ocultar' },
              { value: 'count', label: 'Mostrar quantidade' },
              { value: 'names', label: 'Mostrar quantidade e nomes' },
            ]}
            onChange={(value) => {
              setDraftTravelers(value as TravelerVisibility);
              setFeedback('');
              setCopyFallback(null);
              setShareError('');
              changeSharing.reset();
            }}
          />
        </div>
        <p id={travelerVisibilityHint} className="text-sm text-text-secondary">
          Ao compartilhar nomes, qualquer pessoa com o link também verá os nomes adicionados depois.
        </p>
        {hasUnsavedSettings ? (
          <p className="text-sm text-text-secondary">
            Salve as opções de visibilidade para compartilhar com esta prévia.
          </p>
        ) : null}
        {!status.active || hasUnsavedSettings ? (
          <div className="space-y-2">
            <Button
              isLoading={changeSharing.isPending && !revokeOpen}
              disabled={!preview.isSuccess}
              onClick={() => save(settings)}
            >
              {status.active
                ? 'Salvar visibilidade'
                : wasRevoked
                  ? 'Ativar novo link'
                  : 'Ativar link'}
            </Button>
            {sharingFailed && !revokeOpen ? (
              <p role="alert" className="text-sm text-danger">
                Não foi possível salvar o compartilhamento. Tente novamente.
              </p>
            ) : null}
          </div>
        ) : (
          <div className="flex flex-col flex-wrap gap-2 sm:flex-row">
            {nativeShare ? (
              <Button
                disabled={changeSharing.isPending}
                leftIcon={<Share2 size={17} aria-hidden="true" />}
                onClick={() => void shareLink()}
              >
                Compartilhar
              </Button>
            ) : null}
            <Button
              variant={nativeShare ? 'secondary' : 'primary'}
              disabled={changeSharing.isPending}
              leftIcon={<Copy size={17} aria-hidden="true" />}
              onClick={() => void copyLink()}
            >
              Copiar link
            </Button>
            <Button
              variant="secondary"
              disabled={changeSharing.isPending}
              leftIcon={<Copy size={17} aria-hidden="true" />}
              onClick={() => void copyMessage()}
            >
              Copiar mensagem
            </Button>
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ variant: 'ghost' })}
            >
              Abrir página pública <span className="sr-only">(nova aba)</span>
            </a>
          </div>
        )}
        {copyFallback === 'link' && status.active && !hasUnsavedSettings ? (
          <label className="block space-y-1 text-sm">
            <span>Endereço do link</span>
            <input
              ref={copyField}
              value={url}
              readOnly
              onFocus={(event) => event.currentTarget.select()}
              className="min-h-11 w-full rounded-lg border border-border-strong bg-bg-elevated px-3"
            />
          </label>
        ) : null}
        {copyFallback === 'message' && status.active && !hasUnsavedSettings ? (
          <label className="block space-y-1 text-sm">
            <span>Mensagem pronta para compartilhar</span>
            <textarea
              ref={copyMessageField}
              value={shareMessage}
              readOnly
              rows={3}
              onFocus={(event) => event.currentTarget.select()}
              className="w-full rounded-lg border border-border-strong bg-bg-elevated p-3 text-sm"
            />
          </label>
        ) : null}
        <p role="status" className="text-sm text-text-secondary empty:sr-only">
          {feedback}
        </p>
        {shareError ? (
          <p role="alert" className="text-sm text-danger">
            {shareError}
          </p>
        ) : null}
        {status.active ? (
          <ConfirmDialog
            trigger={
              <Button
                variant="ghost"
                disabled={changeSharing.isPending}
                className="px-0 text-danger hover:bg-transparent hover:underline"
              >
                Desativar link
              </Button>
            }
            open={revokeOpen}
            onOpenChange={(open) => {
              setRevokeOpen(open);
              changeSharing.reset();
            }}
            title="Desativar link?"
            description="O endereço atual deixará de abrir o roteiro. Ao ativar novamente, você receberá outro link. PDFs já salvos continuam disponíveis."
            confirmLabel="Desativar link"
            isConfirming={changeSharing.isPending}
            onConfirm={() => save(null)}
          >
            {sharingFailed ? (
              <p role="alert" className="mt-3 text-sm text-danger">
                Não foi possível desativar o link. Tente novamente.
              </p>
            ) : null}
          </ConfirmDialog>
        ) : null}
      </section>
      <section aria-labelledby="sharing-preview-heading" className="space-y-4">
        <h2 id="sharing-preview-heading" className="font-display text-lg font-semibold">
          Prévia do roteiro
        </h2>
        {preview.isPending ? (
          <SharedItineraryLoading />
        ) : preview.isError ? (
          <StateFeedback
            variant="error"
            title="Não foi possível carregar a prévia"
            onAction={() => void preview.refetch()}
          />
        ) : (
          <SharedItineraryDocument itinerary={preview.data} embedded compact />
        )}
      </section>
    </>
  );
}
