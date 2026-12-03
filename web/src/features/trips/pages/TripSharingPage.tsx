import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Copy, Share2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { readApiError } from '@/shared/api/error-reader';
import { ROUTES } from '@/shared/routes/routes';
import { Badge, Button, ConfirmDialog, StateFeedback, buttonVariants } from '@/shared/ui';
import {
  enableTripSharing,
  getTripSharing,
  getTripSharingPreview,
  revokeTripSharing,
  type TripSharingStatus,
} from '../api/trip-sharing-api';
import { SharedItineraryDocument, SharedItineraryLoading } from '../ui/SharedItineraryDocument';

export function TripSharingPage() {
  const { tripId = '' } = useParams();
  const statusQuery = useQuery({
    queryKey: ['trip-sharing', tripId],
    queryFn: ({ signal }) => getTripSharing(tripId, signal),
    refetchOnWindowFocus: 'always',
  });

  return (
    <section className="mx-auto w-full max-w-3xl space-y-6">
      <title>Compartilhar roteiro · Poente</title>
      <Link to={ROUTES.tripDetails(tripId)} className={buttonVariants({ variant: 'ghost' })}>
        <ArrowLeft size={17} aria-hidden="true" /> Voltar ao roteiro
      </Link>
      <div className="space-y-2">
        <h1 className="font-display text-2xl font-semibold md:text-3xl">Compartilhar roteiro</h1>
      </div>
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
  const [revokeOpen, setRevokeOpen] = useState(false);
  const [wasRevoked, setWasRevoked] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [shareError, setShareError] = useState('');
  const [showCopyField, setShowCopyField] = useState(false);
  const costsCheckbox = useRef<HTMLInputElement>(null);
  const sharingHeading = useRef<HTMLHeadingElement>(null);
  const includeCosts = draftCosts ?? status.includeCosts;
  const hasUnsavedCosts = status.active && includeCosts !== status.includeCosts;
  const queryClient = useQueryClient();
  const preview = useQuery({
    queryKey: ['trip-sharing', tripId, 'preview', includeCosts],
    queryFn: ({ signal }) => getTripSharingPreview(tripId, includeCosts, signal),
  });

  const changeSharing = useMutation({
    mutationFn: async (nextCosts: boolean | null): Promise<TripSharingStatus> => {
      if (nextCosts !== null)
        return enableTripSharing(tripId, nextCosts, status.active ? status.token : undefined);
      if (status.active) await revokeTripSharing(tripId, status.token);
      return { active: false, includeCosts: false };
    },
    onSuccess: (updated, nextCosts) => {
      queryClient.setQueryData(['trip-sharing', tripId], updated);
      setDraftCosts(null);
      setRevokeOpen(false);
      setShowCopyField(false);
      setWasRevoked(nextCosts === null);
      requestAnimationFrame(() => {
        if (nextCosts === null || !status.active) sharingHeading.current?.focus();
        else costsCheckbox.current?.focus();
      });
      setFeedback(
        nextCosts === null
          ? 'Link desativado.'
          : status.active
            ? 'Visibilidade dos custos atualizada no mesmo link.'
            : 'Link ativado.',
      );
    },
    onError: async (error) => {
      if (readApiError(error).code !== 'TRIP_SHARING_CHANGED') return;
      setDraftCosts(null);
      setRevokeOpen(false);
      setShowCopyField(false);
      setShareError('O link mudou em outra sessão. Confira o estado atualizado.');
      await queryClient.invalidateQueries({ queryKey: ['trip-sharing', tripId], exact: true });
      requestAnimationFrame(() => costsCheckbox.current?.focus());
    },
  });
  const sharingFailed =
    changeSharing.isError && readApiError(changeSharing.error).code !== 'TRIP_SHARING_CHANGED';

  const url = status.active
    ? new URL(`${ROUTES.sharedItinerary}#${status.token}`, window.location.origin).href
    : '';
  const nativeShare = typeof navigator.share === 'function';

  async function copyLink() {
    setShareError('');
    setFeedback('');
    try {
      await navigator.clipboard.writeText(url);
      setFeedback('Link copiado.');
    } catch {
      setShowCopyField(true);
      setFeedback('Selecione e copie o endereço do link.');
    }
  }

  async function shareLink() {
    setShareError('');
    setFeedback('');
    try {
      await navigator.share({ text: 'Veja o roteiro da viagem no Poente.', url });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        setShareError('O menu de compartilhamento não abriu. Use Copiar link.');
      }
    }
  }

  function save(nextCosts: boolean | null) {
    setFeedback('');
    setShareError('');
    changeSharing.mutate(nextCosts);
  }

  return (
    <>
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
            Qualquer pessoa com o endereço pode consultar o roteiro atualizado.
          </p>
        ) : wasRevoked ? (
          <p className="text-sm text-text-secondary">PDFs já salvos continuam disponíveis.</p>
        ) : (
          <p className="text-sm text-text-secondary">O roteiro está visível apenas para você.</p>
        )}
        {status.active ? (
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
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ variant: 'ghost' })}
            >
              Abrir página pública <span className="sr-only">(nova aba)</span>
            </a>
          </div>
        ) : null}
        {showCopyField ? (
          <label className="block space-y-1 text-sm">
            <span>Endereço do link</span>
            <input
              value={url}
              readOnly
              onFocus={(event) => event.currentTarget.select()}
              className="min-h-11 w-full rounded-lg border border-border-strong bg-bg-elevated px-3"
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
        <label className="flex min-h-11 w-fit cursor-pointer items-center gap-3 text-sm font-medium">
          <input
            type="checkbox"
            ref={costsCheckbox}
            checked={includeCosts}
            disabled={changeSharing.isPending}
            onChange={(event) => {
              setDraftCosts(event.target.checked);
              setFeedback('');
              changeSharing.reset();
            }}
            className="size-5 shrink-0 accent-accent-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text"
          />
          Incluir custos
        </label>
        {hasUnsavedCosts ? (
          <p className="text-sm text-text-secondary">
            A mudança está na prévia. Salve para aplicá-la ao link ativo.
          </p>
        ) : null}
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
        {!status.active || hasUnsavedCosts ? (
          <div className="space-y-2 border-t border-border-subtle pt-4">
            {!status.active ? (
              <p className="text-sm text-text-secondary">
                Após a ativação, qualquer pessoa com o endereço pode consultar o roteiro.
              </p>
            ) : null}
            <Button
              isLoading={changeSharing.isPending && !revokeOpen}
              disabled={!preview.isSuccess}
              onClick={() => save(includeCosts)}
            >
              {status.active
                ? 'Salvar visibilidade dos custos'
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
        ) : null}
      </section>
    </>
  );
}
