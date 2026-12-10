export const SWIPE_LOCK_PX = 10;
export const SWIPE_THRESHOLD_PX = 88;
export const SWIPE_EXIT_PX = 360;
export const MORE_OPTIONS_ID = 'more-options';
// The API stores this label for the choice, independently of the interface language.
export const MORE_OPTIONS_LABEL = 'Ver outras opções';
export const REFRESH_LODGING_ID = 'refresh-lodging';

const SWIPE_MAX_ROTATION_DEG = 10;
const SWIPE_INTENT_PX = 16;

export type DragAxis = 'horizontal' | 'vertical' | 'pending';
export type SwipeOutcome = 'keep' | 'discard' | 'cancel';
export type SwipeIntent = 'keep' | 'discard' | null;

export interface SwipeFrame {
  translateX: number;
  rotateDeg: number;
  opacity: number;
  intent: SwipeIntent;
  progress: number;
}

export interface DeckState {
  index: number;
  selected: string[];
  /** Last move, so the card can slide in from the matching side. */
  direction: 'forward' | 'back';
}

export type DeckAction =
  | { type: 'keep'; id: string }
  | { type: 'discard'; id: string }
  | { type: 'back' }
  | { type: 'restart' };

export const initialDeck: DeckState = { index: 0, selected: [], direction: 'forward' };

/** Locks drag direction once pointer displacement passes `lockDistance` so vertical chat scroll stays free. */
export function classifyDragAxis(
  dx: number,
  dy: number,
  lockDistance: number = SWIPE_LOCK_PX,
): DragAxis {
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);
  if (absX < lockDistance && absY < lockDistance) return 'pending';
  return absX > absY ? 'horizontal' : 'vertical';
}

/** Resolves a completed horizontal drag against the keep/discard distance threshold. */
export function resolveSwipeOutcome(
  dx: number,
  threshold: number = SWIPE_THRESHOLD_PX,
): SwipeOutcome {
  if (dx >= threshold) return 'keep';
  if (dx <= -threshold) return 'discard';
  return 'cancel';
}

/** Computes GPU-only transform, opacity, and intent overlay values for a live horizontal drag. */
export function swipeTransform(dx: number, threshold: number = SWIPE_THRESHOLD_PX): SwipeFrame {
  const progress = Math.min(Math.abs(dx) / threshold, 1);
  const rawRotation = (dx / threshold) * 8;
  const rotateDeg = Math.max(
    -SWIPE_MAX_ROTATION_DEG,
    Math.min(SWIPE_MAX_ROTATION_DEG, rawRotation),
  );
  const opacity = Number((1 - progress * 0.18).toFixed(3));
  const intent: SwipeIntent =
    dx >= SWIPE_INTENT_PX ? 'keep' : dx <= -SWIPE_INTENT_PX ? 'discard' : null;
  return { translateX: dx, rotateDeg, opacity, intent, progress };
}

/** One-at-a-time deck: `index === total` is the summary step. */
export function deckReducer(total: number) {
  return (state: DeckState, action: DeckAction): DeckState => {
    switch (action.type) {
      case 'keep':
        return {
          index: Math.min(state.index + 1, total),
          selected: state.selected.includes(action.id)
            ? state.selected
            : [...state.selected, action.id],
          direction: 'forward',
        };
      case 'discard':
        // Discarding an option kept earlier (after going back) drops the pick.
        return {
          index: Math.min(state.index + 1, total),
          selected: state.selected.filter((item) => item !== action.id),
          direction: 'forward',
        };
      case 'back':
        return { ...state, index: Math.max(state.index - 1, 0), direction: 'back' };
      case 'restart':
        return { ...state, index: 0, direction: 'back' };
    }
  };
}
