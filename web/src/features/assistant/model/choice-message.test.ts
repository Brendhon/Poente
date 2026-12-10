import { describe, expect, it } from 'vitest';
import { readChoiceMessage } from './choice-message';

describe('readChoiceMessage', () => {
  it('shows the picked labels whole', () => {
    expect(readChoiceMessage('Escolha do turno 12 [1, 3]: Praia, Museu')).toEqual({
      moreOptions: false,
      labels: 'Praia, Museu',
    });
    expect(readChoiceMessage('Escolha do turno 4 [p1]: Museu do Frevo — Recife Antigo')).toEqual({
      moreOptions: false,
      labels: 'Museu do Frevo — Recife Antigo',
    });
  });

  it('recognizes only the exact single more-options ID in the stored choice', () => {
    expect(readChoiceMessage('Escolha do turno 9 [more-options]: Ver outras opções')).toEqual({
      labels: 'Ver outras opções',
      moreOptions: true,
    });
    expect(
      readChoiceMessage('Escolha do turno 9 [more-options]: Ver outras opções — Só na orla'),
    ).toEqual({
      labels: 'Ver outras opções',
      moreOptions: true,
      note: ' — Só na orla',
    });
    for (const ids of ['more-options-extra', 'p1, more-options', 'MORE-OPTIONS']) {
      expect(readChoiceMessage(`Escolha do turno 9 [${ids}]: Ver outras opções`)).toEqual({
        labels: 'Ver outras opções',
        moreOptions: false,
      });
    }
  });

  it('leaves ordinary messages alone', () => {
    expect(readChoiceMessage('Quero ir à praia')).toBeNull();
  });
});
