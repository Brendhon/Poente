import { MORE_OPTIONS_ID, MORE_OPTIONS_LABEL, REFRESH_LODGING_ID } from './deck';

/** Matches the traveler message the API stores for a picked choice. */
const CHOICE_PATTERN = /^Escolha do turno \d+ \[([^\]]*)\]: ([\s\S]*)$/;

/**
 * Only the fixed more-options choice has a known label boundary for an appended note.
 */
export function readChoiceMessage(
  question: string,
): { labels: string; moreOptions: boolean; refreshLodging?: true; note?: string } | null {
  const match = CHOICE_PATTERN.exec(question);
  if (!match) return null;
  const [, ids, labels] = match;
  if (ids === REFRESH_LODGING_ID) return { labels, moreOptions: false, refreshLodging: true };
  const moreOptions = ids === MORE_OPTIONS_ID;
  return moreOptions && labels.startsWith(`${MORE_OPTIONS_LABEL} — `)
    ? { labels: MORE_OPTIONS_LABEL, moreOptions, note: labels.slice(MORE_OPTIONS_LABEL.length) }
    : { labels, moreOptions };
}
