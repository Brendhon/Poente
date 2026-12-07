import {
  ArrowLeft,
  Check,
  ExternalLink,
  Heart,
  MapPin,
  RotateCcw,
  Search,
  Send,
  Star,
  X,
} from 'lucide-react';
import {
  useEffect,
  useReducer,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import {
  formatPlacePriceLevel,
  PlacePhotoCarousel,
  toSafeExternalHref,
  usePlaceDetailsQuery,
} from '@/features/trips';
import { getIntlLocale, useActiveLocale } from '@/shared/i18n';
import { Button, cn } from '@/shared/ui';
import type { AtlasDraft } from '../hooks/useAtlasSend';
import {
  MORE_OPTIONS_ID,
  MORE_OPTIONS_LABEL,
  SWIPE_EXIT_PX,
  classifyDragAxis,
  deckReducer,
  initialDeck,
  resolveSwipeOutcome,
  swipeTransform,
  type DragAxis,
} from '../model/deck';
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
  const locale = useActiveLocale();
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
                <span>
                  ({details.userRatingCount.toLocaleString(getIntlLocale(locale))} avaliações)
                </span>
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

const SWIPE_EXIT_MS = 180;
const SWIPE_IGNORE_SELECTOR =
  '[role="group"][aria-roledescription="carrossel"], button, a, input, textarea, select';

interface ActiveDrag {
  pointerId: number;
  startX: number;
  startY: number;
  axis: DragAxis;
  dx: number;
  captured: boolean;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    Boolean(window.matchMedia('(prefers-reduced-motion: reduce)')?.matches)
  );
}

function isSwipeIgnoredTarget(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(SWIPE_IGNORE_SELECTOR) !== null;
}

/** Curated places, one card at a time; only the picked place IDs go back to the Atlas. */
export function OptionsDeck({ block, turnId, interactive, onAnswer }: OptionsDeckProps) {
  const total = block.options.length;
  const [state, dispatch] = useReducer(deckReducer(total), initialDeck);
  const [dragOffset, setDragOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [exiting, setExiting] = useState<'keep' | 'discard' | null>(null);
  const dragRef = useRef<ActiveDrag | null>(null);
  const exitTimerRef = useRef<number | null>(null);

  // A deck that turns read-only (or unmounts) mid-exit must not answer with a stale pick.
  useEffect(() => {
    return () => {
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
        // Otherwise a deck that turns interactive again stays locked mid-exit.
        setExiting(null);
        setDragOffset(0);
      }
    };
  }, [interactive]);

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
  const reducedMotion = prefersReducedMotion();
  const frame = swipeTransform(dragOffset);

  function send(picks: PlaceOption[]) {
    onAnswer({
      choice: {
        turnId,
        ids: picks.map((item) => item.placeId),
        labels: picks.map((item) => item.displayName),
      },
    });
  }

  function sendMoreOptions() {
    onAnswer({
      choice: {
        turnId,
        ids: [MORE_OPTIONS_ID],
        labels: [MORE_OPTIONS_LABEL],
      },
    });
  }

  function commitChoice(action: 'keep' | 'discard', current: PlaceOption) {
    setDragOffset(0);
    setDragging(false);
    setExiting(null);
    if (action === 'keep') {
      if (single) {
        send([current]);
      } else {
        dispatch({ type: 'keep', id: current.placeId });
      }
      return;
    }
    dispatch({ type: 'discard', id: current.placeId });
  }

  function triggerSwipeExit(action: 'keep' | 'discard', current: PlaceOption) {
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
    if (prefersReducedMotion()) {
      commitChoice(action, current);
      return;
    }
    setDragging(false);
    setExiting(action);
    exitTimerRef.current = window.setTimeout(() => {
      exitTimerRef.current = null;
      commitChoice(action, current);
    }, SWIPE_EXIT_MS);
  }

  function handlePointerDown(event: PointerEvent<HTMLElement>) {
    if (!option || exiting !== null) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (isSwipeIgnoredTarget(event.target)) return;
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      axis: 'pending',
      dx: 0,
      captured: false,
    };
  }

  function handlePointerMove(event: PointerEvent<HTMLElement>) {
    const active = dragRef.current;
    if (!active || active.pointerId !== event.pointerId) return;
    const dx = event.clientX - active.startX;
    const dy = event.clientY - active.startY;
    if (active.axis === 'pending') {
      const axis = classifyDragAxis(dx, dy);
      if (axis === 'pending') return;
      if (axis === 'vertical') {
        dragRef.current = null;
        return;
      }
      active.axis = 'horizontal';
      if (typeof event.currentTarget.setPointerCapture === 'function') {
        try {
          event.currentTarget.setPointerCapture(event.pointerId);
          active.captured = true;
        } catch {
          // Pointer capture can fail on synthetic test events; dragging state still works.
        }
      }
      setDragging(true);
    }
    active.dx = dx;
    setDragOffset(dx);
  }

  function finishDrag(event: PointerEvent<HTMLElement>, cancelled: boolean) {
    const active = dragRef.current;
    if (!active || active.pointerId !== event.pointerId) return;
    dragRef.current = null;
    if (active.captured && typeof event.currentTarget.releasePointerCapture === 'function') {
      try {
        event.currentTarget.releasePointerCapture(event.pointerId);
      } catch {
        // Ignore if pointer already detached before release.
      }
    }
    if (active.axis !== 'horizontal') return;
    const outcome = cancelled ? 'cancel' : resolveSwipeOutcome(active.dx);
    if (outcome === 'cancel' || !option) {
      setDragging(false);
      setDragOffset(0);
      return;
    }
    triggerSwipeExit(outcome, option);
  }

  const cardStyle: CSSProperties | undefined = (() => {
    if (reducedMotion) return undefined;
    if (exiting === 'keep') {
      return {
        transform: `translate3d(${SWIPE_EXIT_PX}px, 0, 0) rotate(12deg)`,
        opacity: 0,
        transition: `transform ${SWIPE_EXIT_MS}ms ease-out, opacity ${SWIPE_EXIT_MS}ms ease-out`,
      };
    }
    if (exiting === 'discard') {
      return {
        transform: `translate3d(-${SWIPE_EXIT_PX}px, 0, 0) rotate(-12deg)`,
        opacity: 0,
        transition: `transform ${SWIPE_EXIT_MS}ms ease-out, opacity ${SWIPE_EXIT_MS}ms ease-out`,
      };
    }
    if (dragging) {
      return {
        transform: `translate3d(${frame.translateX}px, 0, 0) rotate(${frame.rotateDeg}deg)`,
        opacity: frame.opacity,
      };
    }
    return {
      transition: 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms ease-out',
    };
  })();

  const sendButton =
    selected.length > 0 ? (
      <Button
        size="sm"
        leftIcon={<Send className="h-3.5 w-3.5" aria-hidden="true" />}
        disabled={exiting !== null}
        onClick={() => send(selected)}
      >
        Enviar escolhas ({selected.length})
      </Button>
    ) : null;

  function handleKey(event: KeyboardEvent<HTMLDivElement>) {
    if (exiting !== null) return;
    if (event.key === 'ArrowLeft' && state.index > 0) dispatch({ type: 'back' });
    if (event.key === 'ArrowRight' && option) dispatch({ type: 'discard', id: option.placeId });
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
          // Entrance slide lives on the wrapper so its fill-mode never overrides drag transforms on <article>.
          <div
            key={state.index}
            className={state.direction === 'forward' ? 'poente-slide-forward' : 'poente-slide-back'}
          >
            <article
              aria-label={`Opção ${state.index + 1} de ${total}`}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={(event) => finishDrag(event, false)}
              onPointerCancel={(event) => finishDrag(event, true)}
              onLostPointerCapture={(event) => finishDrag(event, true)}
              onPointerLeave={(event) => {
                // Without capture, a release outside the card never reaches it.
                if (dragRef.current && !dragRef.current.captured) finishDrag(event, true);
              }}
              style={cardStyle}
              className={cn(
                'touch-pan-y space-y-3 rounded-xl border border-border-strong bg-bg-elevated p-4',
                dragging && 'select-none',
              )}
            >
              <div className="flex min-h-6 items-center justify-between gap-2">
                <p className="text-xs font-medium text-text-secondary" aria-live="polite">
                  {state.index + 1} de {total}
                </p>
                {dragging && frame.intent !== null && !reducedMotion ? (
                  <span
                    aria-hidden="true"
                    style={{ opacity: frame.progress }}
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold',
                      frame.intent === 'keep'
                        ? 'border-success/30 bg-success-soft text-success'
                        : 'border-danger/30 bg-danger-soft text-danger',
                    )}
                  >
                    {frame.intent === 'keep' ? (
                      <>
                        <Heart className="h-3 w-3 fill-current" aria-hidden="true" />
                        Quero
                      </>
                    ) : (
                      <>
                        <X className="h-3 w-3" aria-hidden="true" />
                        Descartar
                      </>
                    )}
                  </span>
                ) : null}
              </div>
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
                  disabled={state.index === 0 || exiting !== null}
                  onClick={() => dispatch({ type: 'back' })}
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  className="flex-1"
                  disabled={exiting !== null}
                  leftIcon={<X className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={() => dispatch({ type: 'discard', id: option.placeId })}
                >
                  Descartar
                </Button>
                <Button
                  size="sm"
                  className="flex-1"
                  disabled={exiting !== null}
                  leftIcon={
                    <Heart
                      className={cn(
                        'h-3.5 w-3.5',
                        !single && state.selected.includes(option.placeId) && 'fill-current',
                      )}
                      aria-hidden="true"
                    />
                  }
                  onClick={() =>
                    single ? send([option]) : dispatch({ type: 'keep', id: option.placeId })
                  }
                >
                  {!single && state.selected.includes(option.placeId) ? 'Escolhida' : 'Quero'}
                </Button>
              </div>
              {/* Picks can be sent from any card, without walking the rest of the deck. */}
              {sendButton ? <div className="flex justify-end">{sendButton}</div> : null}
            </article>
          </div>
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
                Nenhuma opção escolhida. Reveja as opções ou peça outras ao Atlas.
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
              {selected.length === 0 ? (
                <Button
                  size="sm"
                  leftIcon={<Search className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={sendMoreOptions}
                >
                  {MORE_OPTIONS_LABEL}
                </Button>
              ) : null}
              {sendButton}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
