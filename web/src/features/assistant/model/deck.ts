export interface DeckState {
  index: number;
  selected: string[];
  /** Last move, so the card can slide in from the matching side. */
  direction: 'forward' | 'back';
}

export type DeckAction =
  | { type: 'select'; id: string }
  | { type: 'skip'; id: string }
  | { type: 'back' }
  | { type: 'restart' };

export const initialDeck: DeckState = { index: 0, selected: [], direction: 'forward' };

/** One-at-a-time deck: `index === total` is the summary step. */
export function deckReducer(total: number) {
  return (state: DeckState, action: DeckAction): DeckState => {
    switch (action.type) {
      case 'select':
        return {
          index: Math.min(state.index + 1, total),
          selected: state.selected.includes(action.id)
            ? state.selected
            : [...state.selected, action.id],
          direction: 'forward',
        };
      case 'skip':
        // Skipping an option picked earlier (after going back) drops the pick.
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
