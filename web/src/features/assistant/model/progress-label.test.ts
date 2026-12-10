import { describe, expect, it } from 'vitest';
import { i18next } from '@/shared/i18n';
import { progressLabel } from './progress-label';

const t = i18next.getFixedT('pt-BR', 'assistant');

describe('progressLabel', () => {
  it('waits generically before any status and for unknown steps', () => {
    expect(progressLabel(undefined, t)).toBe('Atlas está pensando…');
    expect(progressLabel({ step: 'future-step' }, t)).toBe('Atlas está pensando…');
  });

  it('names the search a web or places step runs', () => {
    expect(progressLabel({ step: 'web', detail: 'clima em Natal em julho' }, t)).toBe(
      'Pesquisando: clima em Natal em julho…',
    );
    expect(progressLabel({ step: 'places', detail: 'restaurantes em Ponta Negra' }, t)).toBe(
      'Buscando: restaurantes em Ponta Negra…',
    );
    expect(progressLabel({ step: 'web' }, t)).toBe('Pesquisando na web…');
  });

  it('labels the remaining steps', () => {
    expect(progressLabel({ step: 'memory' }, t)).toBe('Organizando a memória…');
    expect(progressLabel({ step: 'trip' }, t)).toBe('Consultando sua viagem…');
    expect(progressLabel({ step: 'writing' }, t)).toBe('Escrevendo a resposta…');
  });
});
