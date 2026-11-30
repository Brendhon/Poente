import { describe, expect, it } from 'vitest';
import { progressLabel } from './progress-label';

describe('progressLabel', () => {
  it('waits generically before any status and for unknown steps', () => {
    expect(progressLabel(undefined)).toBe('Atlas está pensando…');
    expect(progressLabel({ step: 'future-step' })).toBe('Atlas está pensando…');
  });

  it('names the search a web or places step runs', () => {
    expect(progressLabel({ step: 'web', detail: 'clima em Natal em julho' })).toBe(
      'Pesquisando: clima em Natal em julho…',
    );
    expect(progressLabel({ step: 'places', detail: 'restaurantes em Ponta Negra' })).toBe(
      'Buscando: restaurantes em Ponta Negra…',
    );
    expect(progressLabel({ step: 'web' })).toBe('Pesquisando na web…');
  });

  it('labels the remaining steps', () => {
    expect(progressLabel({ step: 'memory' })).toBe('Organizando a memória…');
    expect(progressLabel({ step: 'trip' })).toBe('Consultando sua viagem…');
    expect(progressLabel({ step: 'writing' })).toBe('Escrevendo a resposta…');
  });
});
