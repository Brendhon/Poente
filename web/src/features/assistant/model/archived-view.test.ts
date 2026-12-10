import { afterEach, describe, expect, it } from 'vitest';
import { applyLocale, DEFAULT_LOCALE, i18next } from '@/shared/i18n';
import { archivedMeta, formatArchivedAt } from './archived-view';

afterEach(() => {
  applyLocale(DEFAULT_LOCALE);
});

describe('archived-view', () => {
  const sampleDate = '2026-11-12T17:30:00Z';

  it('formats archived timestamps in pt-BR and en', () => {
    const pt = formatArchivedAt(sampleDate, 'pt-BR');
    const en = formatArchivedAt(sampleDate, 'en');

    expect(pt).toContain('2026');
    expect(en).toMatch(/Nov\s+12,\s+2026/i);
    expect(pt).not.toBe(en);
  });

  it('uses the active locale when formatting archivedMeta without explicit locale', () => {
    applyLocale('en');
    const meta = archivedMeta(
      {
        id: '1',
        tripId: null,
        preview: 'Trip',
        updatedAt: sampleDate,
        messageCount: 3,
      },
      i18next.getFixedT('en', 'assistant'),
    );
    expect(meta).toMatch(/Nov\s+12,\s+2026/i);
    expect(meta).toContain('3 messages');
  });
});
