import { describe, expect, it } from 'vitest';
import {
  SWIPE_LOCK_PX,
  SWIPE_THRESHOLD_PX,
  classifyDragAxis,
  deckReducer,
  initialDeck,
  resolveSwipeOutcome,
  swipeTransform,
} from './deck';

describe('deckReducer', () => {
  const reduce = deckReducer(3);

  it('moves one option at a time and reaches the summary', () => {
    let state = reduce(initialDeck, { type: 'keep', id: 'a' });
    state = reduce(state, { type: 'discard', id: 'b' });
    state = reduce(state, { type: 'keep', id: 'c' });
    expect(state).toMatchObject({ index: 3, selected: ['a', 'c'] });
    expect(reduce(state, { type: 'discard', id: 'x' }).index).toBe(3);
  });

  it('goes back without losing picks and never duplicates one', () => {
    let state = reduce(initialDeck, { type: 'keep', id: 'a' });
    state = reduce(state, { type: 'back' });
    expect(state).toMatchObject({ index: 0, direction: 'back' });
    state = reduce(state, { type: 'keep', id: 'a' });
    expect(state.selected).toEqual(['a']);
    expect(reduce(reduce(state, { type: 'back' }), { type: 'discard', id: 'a' }).selected).toEqual(
      [],
    );
    expect(reduce(state, { type: 'restart' }).index).toBe(0);
  });
});

describe('swipe math', () => {
  it('stays pending under the lock threshold, then locks horizontal or vertical', () => {
    expect(classifyDragAxis(SWIPE_LOCK_PX - 1, SWIPE_LOCK_PX - 2)).toBe('pending');
    expect(classifyDragAxis(SWIPE_LOCK_PX, 4)).toBe('horizontal');
    expect(classifyDragAxis(4, SWIPE_LOCK_PX)).toBe('vertical');
    expect(classifyDragAxis(-24, 24)).toBe('vertical');
  });

  it('resolves keep, discard, and cancel at the swipe threshold', () => {
    expect(resolveSwipeOutcome(SWIPE_THRESHOLD_PX)).toBe('keep');
    expect(resolveSwipeOutcome(-SWIPE_THRESHOLD_PX)).toBe('discard');
    expect(resolveSwipeOutcome(SWIPE_THRESHOLD_PX - 1)).toBe('cancel');
    expect(resolveSwipeOutcome(-(SWIPE_THRESHOLD_PX - 1))).toBe('cancel');
  });

  it('computes clamped rotation, opacity fade, and directional intent', () => {
    expect(swipeTransform(0)).toEqual({
      translateX: 0,
      rotateDeg: 0,
      opacity: 1,
      intent: null,
      progress: 0,
    });
    expect(swipeTransform(SWIPE_THRESHOLD_PX)).toMatchObject({
      translateX: SWIPE_THRESHOLD_PX,
      rotateDeg: 8,
      intent: 'keep',
      progress: 1,
    });
    expect(swipeTransform(-SWIPE_THRESHOLD_PX * 3)).toMatchObject({
      rotateDeg: -10,
      opacity: 0.82,
      intent: 'discard',
      progress: 1,
    });
  });
});
