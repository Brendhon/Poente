import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  filterTimeZoneOptions,
  formatTimeZoneConversionExample,
  getCountryTimeZoneIds,
  getDeviceTimeZone,
  getTimeZoneOptions,
} from './time-zones';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('time-zones model', () => {
  it('builds pt-BR options with UTC offsets including UTC and America/Sao_Paulo', () => {
    const options = getTimeZoneOptions('2026-06-15');
    const utc = options.find((option) => option.id === 'UTC');
    const saoPaulo = options.find((option) => option.id === 'America/Sao_Paulo');

    expect(utc).toBeDefined();
    expect(utc?.offsetLabel).toBe('UTC+0');
    expect(utc?.displayLabel).toContain('Tempo Universal Coordenado');

    expect(saoPaulo).toBeDefined();
    expect(saoPaulo?.city).toBe('Sao Paulo');
    expect(saoPaulo?.offsetLabel).toBe('UTC-3');
    expect(saoPaulo?.regionName).toMatch(/Brasília/i);
  });

  it('filters accent-insensitively by city, pt-BR name, offset, or IANA id and puts country zones first', () => {
    const options = getTimeZoneOptions('2026-06-15');

    const byCity = filterTimeZoneOptions(options, 'sao paulo');
    expect(byCity.some((option) => option.id === 'America/Sao_Paulo')).toBe(true);

    const byRegion = filterTimeZoneOptions(options, 'peru');
    expect(byRegion[0]?.id).toBe('America/Lima');

    const byOffset = filterTimeZoneOptions(options, 'utc-4');
    expect(byOffset.some((option) => option.id === 'America/Manaus')).toBe(true);

    const prioritized = filterTimeZoneOptions(options, 'manaus', [
      'America/Sao_Paulo',
      'America/Manaus',
    ]);
    expect(prioritized[0]?.id).toBe('America/Manaus');

    const allWithBrazilFirst = filterTimeZoneOptions(options, '', [
      'America/Manaus',
      'America/Sao_Paulo',
    ]);
    expect(allWithBrazilFirst.slice(0, 2).map((option) => option.id)).toEqual(
      expect.arrayContaining(['America/Manaus', 'America/Sao_Paulo']),
    );
  });

  it('resolves country time zones for single-zone and multi-zone countries', () => {
    const supported = new Set(getTimeZoneOptions('2026-06-15').map((option) => option.id));

    expect(getCountryTimeZoneIds('PE', supported)).toEqual(['America/Lima']);
    expect(getCountryTimeZoneIds('JP', supported)).toEqual(['Asia/Tokyo']);

    const brazilZones = getCountryTimeZoneIds('BR', supported);
    expect(brazilZones.length).toBeGreaterThan(1);
    expect(brazilZones).toContain('America/Sao_Paulo');
    expect(brazilZones).toContain('America/Manaus');

    expect(getCountryTimeZoneIds(undefined, supported)).toEqual([]);
    expect(getCountryTimeZoneIds('XX', supported)).toEqual([]);
  });

  it('reads device time zone when supported', () => {
    const supported = new Set(['America/Sao_Paulo']);
    vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(
      () =>
        ({
          resolvedOptions: () => ({ timeZone: 'America/Sao_Paulo' }),
        }) as unknown as Intl.DateTimeFormat,
    );

    expect(getDeviceTimeZone(supported)).toBe('America/Sao_Paulo');
    expect(getDeviceTimeZone(new Set(['Europe/Lisbon']))).toBeNull();
  });

  it('formats live 09:00 conversion examples for same, ahead, behind, and next/previous day zones', () => {
    expect(
      formatTimeZoneConversionExample('America/Sao_Paulo', 'America/Sao_Paulo', '2026-06-15'),
    ).toBe(
      'Ex.: uma atividade às 09:00 no roteiro será marcada às 09:00 (mesmo fuso do seu dispositivo).',
    );

    expect(formatTimeZoneConversionExample('America/Lima', 'America/Sao_Paulo', '2026-06-15')).toBe(
      'Ex.: uma atividade às 09:00 no roteiro será marcada às 09:00 no destino (11:00 no seu fuso atual).',
    );

    expect(
      formatTimeZoneConversionExample('America/Manaus', 'America/Sao_Paulo', '2026-06-15'),
    ).toBe(
      'Ex.: uma atividade às 09:00 no roteiro será marcada às 09:00 no destino (10:00 no seu fuso atual).',
    );

    expect(formatTimeZoneConversionExample('Asia/Tokyo', 'America/Sao_Paulo', '2026-06-15')).toBe(
      'Ex.: uma atividade às 09:00 no roteiro será marcada às 09:00 no destino (21:00 (dia anterior) no seu fuso atual).',
    );

    expect(
      formatTimeZoneConversionExample('Invalid/Zone', 'America/Sao_Paulo', '2026-06-15'),
    ).toBeNull();
  });
});
