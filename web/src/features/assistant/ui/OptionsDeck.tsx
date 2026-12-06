import {
  ArrowLeft,
  Check,
  ExternalLink,
  MapPin,
  RotateCcw,
  Send,
  SkipForward,
  Star,
} from 'lucide-react';
import { useReducer, type KeyboardEvent } from 'react';
import {
  formatPlacePriceLevel,
  PlacePhotoCarousel,
  toSafeExternalHref,
  usePlaceDetailsQuery,
} from '@/features/trips';
import { Button, cn } from '@/shared/ui';
import type { AtlasDraft } from '../hooks/useAtlasSend';
import { deckReducer, initialDeck } from '../model/deck';
import type { OptionsBlock, PlaceOption } from '../model/atlas-types';

export interface OptionsDeckProps {
  block: OptionsBlock;
  turnId: number;
  interactive: boolean;
  onAnswer: (draft: AtlasDraft) => void;
}

function mapsHref(option: PlaceOption): string {
  const query = new URLSearchParams({
    api: '1',
    query: option.displayName,
    query_place_id: option.placeId,
  });
  return `https://www.google.com/maps/search/?${query}`;
}

const LINK_CLASS =
  'inline-flex min-h-11 items-center gap-1.5 rounded-lg text-xs font-medium text-accent-text hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-text sm:min-h-0';

function ExternalTextLink({ href, label }: { href: string; label: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
      <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      {label}
      <span className="sr-only">(abre em nova aba)</span>
    </a>
  );
}

/** Photos, rating, price, and links of the option on screen, loaded only when it is shown. */
function OptionDetails({ option }: { option: PlaceOption }) {
  const details = usePlaceDetailsQuery(option.placeId).data;
  const priceLabel = details ? formatPlacePriceLevel(details.priceLevel, details.priceRange) : null;
  const websiteHref = toSafeExternalHref(details?.websiteUri);
  const mapsLink = toSafeExternalHref(details?.googleMapsUri) ?? mapsHref(option);

  return (
    <>
      <PlacePhotoCarousel placeId={option.placeId} placeName={option.displayName} />
      {details?.rating != null || priceLabel ? (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-secondary">
          {details?.rating != null ? (
            <span className="inline-flex items-center gap-1">
              <Star
                className="h-3.5 w-3.5 shrink-0 fill-current text-accent-text"
                aria-hidden="true"
              />
              <span className="text-text-primary">{details.rating.toFixed(1)}</span>
              {details.userRatingCount != null ? (
                <span>({details.userRatingCount.toLocaleString('pt-BR')} avaliações)</span>
              ) : null}
            </span>
          ) : null}
          {priceLabel ? <span>Preço: {priceLabel}</span> : null}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-x-4">
        {websiteHref ? <ExternalTextLink href={websiteHref} label="Site oficial" /> : null}
        <ExternalTextLink href={mapsLink} label="Ver no Google Maps" />
      </div>
    </>
  );
}

/** Curated places, one card at a time; only the picked place IDs go back to the Atlas. */
export function OptionsDeck({ block, turnId, interactive, onAnswer }: OptionsDeckProps) {
  const total = block.options.length;
  const [state, dispatch] = useReducer(deckReducer(total), initialDeck);

  if (!interactive) {
    return (
      <ul className="space-y-1.5" aria-label="Opções sugeridas">
        {block.options.map((option) => (
          <li key={option.placeId} className="flex items-start gap-2 text-sm text-text-secondary">
            <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="min-w-0 break-words">
              {option.displayName}
              {option.note ? ` — ${option.note}` : null}
            </span>
          </li>
        ))}
      </ul>
    );
  }

  const option = block.options[state.index];
  const selected = block.options.filter((item) => state.selected.includes(item.placeId));
  const single = block.mode === 'single';

  function send(picks: PlaceOption[]) {
    onAnswer({
      choice: {
        turnId,
        ids: picks.map((item) => item.placeId),
        labels: picks.map((item) => item.displayName),
      },
    });
  }

  const sendButton =
    selected.length > 0 ? (
      <Button
        size="sm"
        leftIcon={<Send className="h-3.5 w-3.5" aria-hidden="true" />}
        onClick={() => send(selected)}
      >
        Enviar escolhas ({selected.length})
      </Button>
    ) : null;

  function handleKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'ArrowLeft' && state.index > 0) dispatch({ type: 'back' });
    if (event.key === 'ArrowRight' && option) dispatch({ type: 'skip', id: option.placeId });
  }

  return (
    <div
      role="region"
      aria-roledescription="carrossel"
      aria-label="Opções sugeridas pelo Atlas"
      onKeyDown={handleKey}
      className="space-y-3"
    >
      {/* The reply above already introduces the cards; the block title would repeat it. */}
      <div className="overflow-hidden rounded-xl">
        {option ? (
          <article
            key={state.index}
            aria-label={`Opção ${state.index + 1} de ${total}`}
            className={cn(
              'space-y-3 rounded-xl border border-border-strong bg-bg-elevated p-4',
              state.direction === 'forward' ? 'poente-slide-forward' : 'poente-slide-back',
            )}
          >
            <p className="text-xs font-medium text-text-secondary" aria-live="polite">
              {state.index + 1} de {total}
            </p>
            <div className="space-y-1">
              <h3 className="break-words text-base font-medium text-text-primary">
                {option.displayName}
              </h3>
              {option.note ? (
                <p className="break-words text-sm text-text-primary">{option.note}</p>
              ) : null}
              {option.formattedAddress ? (
                <p className="flex items-start gap-1.5 text-xs text-text-secondary">
                  <MapPin
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-text"
                    aria-hidden="true"
                  />
                  <span className="min-w-0 break-words">{option.formattedAddress}</span>
                </p>
              ) : null}
            </div>
            <OptionDetails option={option} />
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="ghost"
                size="icon"
                aria-label="Opção anterior"
                disabled={state.index === 0}
                onClick={() => dispatch({ type: 'back' })}
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              </Button>
              <Button
                variant="secondary"
                size="sm"
                className="flex-1"
                leftIcon={<SkipForward className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={() => dispatch({ type: 'skip', id: option.placeId })}
              >
                Pular
              </Button>
              <Button
                size="sm"
                className="flex-1"
                leftIcon={<Check className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={() =>
                  single ? send([option]) : dispatch({ type: 'select', id: option.placeId })
                }
              >
                {single
                  ? 'Escolher esta'
                  : state.selected.includes(option.placeId)
                    ? 'Escolhida'
                    : 'Quero esta'}
              </Button>
            </div>
            {/* Picks can be sent from any card, without walking the rest of the deck. */}
            {sendButton ? <div className="flex justify-end">{sendButton}</div> : null}
          </article>
        ) : (
          <div className="poente-slide-forward space-y-3 rounded-xl border border-border-strong bg-bg-elevated p-4">
            {selected.length > 0 ? (
              <>
                <p className="text-sm font-medium text-text-primary">
                  {selected.length === 1
                    ? 'Você escolheu 1 opção'
                    : `Você escolheu ${selected.length} opções`}
                </p>
                <ul className="space-y-1 text-sm text-text-secondary">
                  {selected.map((item) => (
                    <li key={item.placeId} className="flex items-start gap-1.5">
                      <Check
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success"
                        aria-hidden="true"
                      />
                      <span className="min-w-0 break-words">{item.displayName}</span>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="text-sm text-text-secondary">
                Nenhuma opção escolhida. Reveja as opções ou conte ao Atlas o que procura.
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={() => dispatch({ type: 'restart' })}
              >
                Rever
              </Button>
              {sendButton}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
