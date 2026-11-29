export interface TextRun {
  text: string;
  emphasis?: 'strong' | 'em';
}

const EMPHASIS = /\*\*([^*\n]+)\*\*|\*([^*\n]+)\*/g;

/**
 * Splits reply text into plain and emphasized runs. Replies may carry `**bold**` and `*italic*`
 * (grounded answers do); the rest stays literal text, so no markup ever reaches the DOM.
 */
export function splitEmphasis(text: string): TextRun[] {
  const runs: TextRun[] = [];
  let last = 0;
  for (const match of text.matchAll(EMPHASIS)) {
    if (match.index > last) runs.push({ text: text.slice(last, match.index) });
    runs.push(
      match[1] ? { text: match[1], emphasis: 'strong' } : { text: match[2], emphasis: 'em' },
    );
    last = match.index + match[0].length;
  }
  if (last < text.length) runs.push({ text: text.slice(last) });
  return runs;
}
