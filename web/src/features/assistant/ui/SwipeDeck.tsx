import { ArrowLeft, Check, Heart, RotateCcw, Send, X } from 'lucide-react';
import {
  useEffect,
  useReducer,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';
import { Button, cn } from '@/shared/ui';
import {
  SWIPE_EXIT_PX,
  classifyDragAxis,
  deckReducer,
  initialDeck,
  resolveSwipeOutcome,
  swipeTransform,
  type DragAxis,
} from '../model/deck';

export interface SwipeDeckProps<T> {
  items: readonly T[];
  idOf: (item: T) => string;
  labelOf: (item: T) => string;
  /** single: the first "keep" answers at once; multi: picks pile up until sent. */
  single: boolean;
  /** Card body between the position header and the keep/discard buttons. */
  renderCard: (item: T) => ReactNode;
  onSend: (picks: T[]) => void;
  /** Extra action on the end card when nothing was picked, such as asking for other options. */
  endAction?: ReactNode;
  /** Language of the deck's own labels when it differs from the active one. */
  lng?: string;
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

/** One card at a time with swipe, buttons, and keyboard; only the picked items go back. */
export function SwipeDeck<T>({
  items,
  idOf,
  labelOf,
  single,
  renderCard,
  onSend,
  endAction,
  lng,
}: SwipeDeckProps<T>) {
  const { t } = useTranslation(undefined, lng ? { lng } : undefined);
  const total = items.length;
  const [state, dispatch] = useReducer(deckReducer(total), initialDeck);
  const [dragOffset, setDragOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [exiting, setExiting] = useState<'keep' | 'discard' | null>(null);
  const dragRef = useRef<ActiveDrag | null>(null);
  const exitTimerRef = useRef<number | null>(null);

  // A deck that unmounts mid-exit must not answer with a stale pick.
  useEffect(() => {
    return () => {
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
    };
  }, []);

  const item = items[state.index];
  const selected = items.filter((candidate) => state.selected.includes(idOf(candidate)));
  const reducedMotion = prefersReducedMotion();
  const frame = swipeTransform(dragOffset);

  function commitChoice(action: 'keep' | 'discard', current: T) {
    setDragOffset(0);
    setDragging(false);
    setExiting(null);
    if (action === 'keep') {
      if (single) {
        onSend([current]);
      } else {
        dispatch({ type: 'keep', id: idOf(current) });
      }
      return;
    }
    dispatch({ type: 'discard', id: idOf(current) });
  }

  function triggerSwipeExit(action: 'keep' | 'discard', current: T) {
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
    if (item === undefined || exiting !== null) return;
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
    if (outcome === 'cancel' || item === undefined) {
      setDragging(false);
      setDragOffset(0);
      return;
    }
    triggerSwipeExit(outcome, item);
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
        onClick={() => onSend(selected)}
      >
        {t('deck.send', { count: selected.length })}
      </Button>
    ) : null;

  function handleKey(event: KeyboardEvent<HTMLDivElement>) {
    if (exiting !== null) return;
    if (event.key === 'ArrowLeft' && state.index > 0) dispatch({ type: 'back' });
    if (event.key === 'ArrowRight' && item !== undefined)
      dispatch({ type: 'discard', id: idOf(item) });
  }

  const kept = item !== undefined && !single && state.selected.includes(idOf(item));

  return (
    <div
      role="region"
      aria-roledescription="carrossel"
      aria-label={t('deck.region')}
      onKeyDown={handleKey}
      className="space-y-3"
    >
      <div className="overflow-hidden rounded-xl">
        {item !== undefined ? (
          // Entrance slide lives on the wrapper so its fill-mode never overrides drag transforms on <article>.
          <div
            key={state.index}
            className={state.direction === 'forward' ? 'poente-slide-forward' : 'poente-slide-back'}
          >
            <article
              aria-label={t('deck.card', { index: state.index + 1, total })}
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
                  {t('deck.position', { index: state.index + 1, total })}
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
                        {t('deck.keep')}
                      </>
                    ) : (
                      <>
                        <X className="h-3 w-3" aria-hidden="true" />
                        {t('deck.discard')}
                      </>
                    )}
                  </span>
                ) : null}
              </div>
              {renderCard(item)}
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={t('deck.back')}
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
                  onClick={() => dispatch({ type: 'discard', id: idOf(item) })}
                >
                  {t('deck.discard')}
                </Button>
                <Button
                  size="sm"
                  className="flex-1"
                  disabled={exiting !== null}
                  leftIcon={
                    <Heart
                      className={cn('h-3.5 w-3.5', kept && 'fill-current')}
                      aria-hidden="true"
                    />
                  }
                  onClick={() =>
                    single ? onSend([item]) : dispatch({ type: 'keep', id: idOf(item) })
                  }
                >
                  {kept ? t('deck.chosen') : t('deck.keep')}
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
                  {t('deck.picked', { count: selected.length })}
                </p>
                <ul className="space-y-1 text-sm text-text-secondary">
                  {selected.map((pick) => (
                    <li key={idOf(pick)} className="flex items-start gap-1.5">
                      <Check
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success"
                        aria-hidden="true"
                      />
                      <span className="min-w-0 break-words">{labelOf(pick)}</span>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="text-sm text-text-secondary">{t('deck.none')}</p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={() => dispatch({ type: 'restart' })}
              >
                {t('deck.review')}
              </Button>
              {selected.length === 0 ? endAction : null}
              {sendButton}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
