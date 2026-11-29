import { describe, expect, it } from 'vitest';
import { splitEmphasis } from './inline-emphasis';

describe('splitEmphasis', () => {
  it('reads bold and italic runs and keeps the rest literal', () => {
    expect(splitEmphasis('Entre **5 e 10 de fevereiro** *(Fontes: x)*.')).toEqual([
      { text: 'Entre ' },
      { text: '5 e 10 de fevereiro', emphasis: 'strong' },
      { text: ' ' },
      { text: '(Fontes: x)', emphasis: 'em' },
      { text: '.' },
    ]);
    expect(splitEmphasis('2 * 3 = 6')).toEqual([{ text: '2 * 3 = 6' }]);
  });
});
