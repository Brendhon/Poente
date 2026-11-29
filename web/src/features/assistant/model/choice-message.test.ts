import { describe, expect, it } from 'vitest';
import { readChoiceMessage } from './choice-message';

describe('readChoiceMessage', () => {
  it('shows the picked labels whole', () => {
    expect(readChoiceMessage('Escolha do turno 12 [1, 3]: Praia, Museu')).toEqual({
      labels: 'Praia, Museu',
    });
    expect(readChoiceMessage('Escolha do turno 4 [p1]: Museu do Frevo — Recife Antigo')).toEqual({
      labels: 'Museu do Frevo — Recife Antigo',
    });
  });

  it('leaves ordinary messages alone', () => {
    expect(readChoiceMessage('Quero ir à praia')).toBeNull();
  });
});
