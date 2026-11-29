/** Matches the traveler message the API stores for a picked choice. */
const CHOICE_PATTERN = /^Escolha do turno \d+ \[[^\]]*\]: ([\s\S]*)$/;

/**
 * Turns a stored choice message into the picked labels; `null` for ordinary text. This client
 * never sends a note with a choice, so a label containing " — " stays whole.
 */
export function readChoiceMessage(question: string): { labels: string } | null {
  const match = CHOICE_PATTERN.exec(question);
  return match ? { labels: match[1] } : null;
}
