import { afterEach, describe, expect, it } from 'vitest';
import { applyLocale, DEFAULT_LOCALE, i18next } from '@/shared/i18n';
import type { ProposalBlock, ProposalItem } from './atlas-types';
import {
  canDecideAll,
  describeChanges,
  formatDay,
  itemTitle,
  moveConflicts,
  proposedTravelers,
  readableDates,
  tripDeletionImpact,
} from './proposal-view';

const t = i18next.getFixedT('pt-BR', 'assistant');
const en = i18next.getFixedT('en', 'assistant');

afterEach(() => {
  applyLocale(DEFAULT_LOCALE);
});

function item(
  overrides: Partial<ProposalItem['preview']>,
  status: ProposalItem['status'] = 'pending',
): ProposalItem {
  return {
    id: crypto.randomUUID(),
    status,
    preview: { command: { action: 'updateActivity' }, before: {}, after: {}, ...overrides },
  };
}

describe('describeChanges', () => {
  it('uses the trip and profile catalogs for proposal values in the requested language', () => {
    const edit = item({
      after: { type: 'LEISURE', subType: 'MUSEUM', status: 'BOOKED' },
    });
    const profile = item({
      command: { action: 'updateProfile' },
      after: {
        mobilityAccessibility: 'WHEELCHAIR',
        travelInterests: ['history', 'Natureza', 'Meu interesse'],
        preferredPace: 'RELAXED',
      },
    });

    expect(describeChanges(edit, en, 'en').map(({ after }) => after)).toEqual([
      'Leisure',
      'Museum',
      'Booked',
    ]);
    expect(describeChanges(profile, en, 'en').map(({ after }) => after)).toEqual([
      'Wheelchair',
      'History, Nature, Meu interesse',
      'Relaxed',
    ]);
  });

  it('formats English times without changing traveler notes that look like dates', () => {
    const edit = item({ after: { startTime: '14:30:00', notes: '2027-04-13' } });

    expect(describeChanges(edit, en, 'en')).toEqual([
      { label: 'Starts', before: '—', after: '2:30 PM' },
      { label: 'Notes', before: '—', after: '2027-04-13' },
    ]);
  });

  it('formats countries from the proposal code rather than the saved name', () => {
    const edit = item({
      command: { action: 'updateTrip' },
      before: { country: { code: 'CH', name: 'Suíça' } },
      after: { country: { code: 'DE', name: 'Germany' } },
    });

    expect(describeChanges(edit, en, 'en')).toEqual([
      { label: 'Country', before: 'Switzerland', after: 'Germany' },
    ]);
    expect(describeChanges(edit, t, 'pt-BR')).toEqual([
      { label: 'País', before: 'Suíça', after: 'Alemanha' },
    ]);
  });

  it('lists only changed fields of an edit, in pt-BR', () => {
    const edit = item({
      before: { title: 'Museu', startTime: '10:00:00', notes: 'x', type: 'leisure' },
      after: { title: 'Museu', startTime: '14:30:00', notes: 'x', type: 'FOOD' },
    });
    expect(describeChanges(edit, t)).toEqual([
      { label: 'Começa', before: '10:00', after: '14:30' },
      { label: 'Categoria', before: 'Lazer', after: 'Alimentação' },
    ]);
  });

  it('labels each value as the form of its field does', () => {
    const profile = item({
      command: { action: 'updateProfile' },
      before: { mobilityAccessibility: 'none', preferredPace: null },
      after: { mobilityAccessibility: 'OTHER', preferredPace: 'relaxed' },
    });
    expect(describeChanges(profile, t)).toEqual([
      { label: 'Mobilidade', before: 'Sem restrições', after: 'Outra necessidade' },
      { label: 'Ritmo', before: '—', after: 'Tranquilo' },
    ]);

    const activity = item({
      before: { type: 'leisure', subType: 'museum', status: 'idea' },
      after: { type: 'OTHER', subType: 'pharmacy', status: 'booked' },
    });
    expect(describeChanges(activity, t)).toEqual([
      { label: 'Categoria', before: 'Lazer', after: 'Outro' },
      { label: 'Tipo', before: 'Museu', after: 'Farmácia' },
      { label: 'Status', before: 'Ideia', after: 'Reservada' },
    ]);

    const loose = item({
      before: { subType: 'museum' },
      after: { subType: 'Rooftop_Bar' },
    });
    expect(describeChanges(loose, t)).toEqual([
      { label: 'Tipo', before: 'Museu', after: 'Rooftop_Bar' },
    ]);

    const trip = item({
      command: { action: 'updateTrip' },
      before: { profile: { groupComposition: 'couple' } },
      after: { profile: { groupComposition: 'solo', tripInterests: ['nature', 'Forró'] } },
    });
    expect(describeChanges(trip, t)).toEqual([
      { label: 'Grupo', before: 'Casal', after: 'Sozinho' },
      { label: 'Interesses do grupo', before: '—', after: 'Natureza, Forró' },
    ]);

    const shiftedOne = item({
      command: { action: 'updateTrip' },
      before: { startDate: '2027-07-17', endDate: '2027-07-21' },
      after: { startDate: '2027-07-12', endDate: '2027-07-16', shiftedActivitiesCount: 1 },
    });
    expect(describeChanges(shiftedOne, t)).toEqual([
      { label: 'Início', before: '17 de jul 2027', after: '12 de jul 2027' },
      { label: 'Fim', before: '21 de jul 2027', after: '16 de jul 2027' },
      { label: 'Roteiro', after: '1 atividade será deslocada junto' },
    ]);

    const shiftedMany = item({
      command: { action: 'updateTrip' },
      before: { startDate: '2027-07-17', endDate: '2027-07-21' },
      after: { startDate: '2027-07-12', endDate: '2027-07-16', shiftedActivitiesCount: 5 },
    });
    expect(describeChanges(shiftedMany, t)).toEqual([
      { label: 'Início', before: '17 de jul 2027', after: '12 de jul 2027' },
      { label: 'Fim', before: '21 de jul 2027', after: '16 de jul 2027' },
      { label: 'Roteiro', after: '5 atividades serão deslocadas juntas' },
    ]);
  });

  it('shows the proposed cost and currency without losing decimal precision', () => {
    const edit = item({
      before: { cost: { amount: '90.00', currency: 'BRL' } },
      after: { cost: { amount: '185.50', currency: 'BRL' } },
    });
    const [change] = describeChanges(edit, t);
    expect(change.label).toBe('Custo da atividade');
    expect(change.before).toMatch(/R\$\s*90,00 \(BRL\)/);
    expect(change.after).toMatch(/R\$\s*185,50 \(BRL\)/);
  });

  it('prints the API scale even when the browser defaults to zero decimal places', () => {
    const edit = item({ after: { cost: { amount: '10.123', currency: 'IQD' } } });
    expect(describeChanges(edit, t)[0].after).toMatch(/10,123.*\(IQD\)/);
  });

  it('summarizes a creation, flattening the trip profile and translating interests', () => {
    const create = item({
      command: { action: 'createTrip' },
      before: {},
      after: {
        name: 'Recife',
        country: { code: 'BR', name: 'Brasil' },
        startDate: '2027-03-10',
        profile: {
          travelerCount: 2,
          budgetTier: 'comfort',
          tripInterests: ['nature', 'culture', 'history', 'adventure', 'gastronomy'],
        },
      },
    });
    expect(itemTitle(create, t)).toBe('Recife');
    expect(describeChanges(create, t)).toEqual([
      { label: 'País', after: 'Brasil' },
      { label: 'Início', after: '10 de mar 2027' },
      { label: 'Viajantes sem nome', after: '2' },
      { label: 'Orçamento', after: 'Conforto' },
      {
        label: 'Interesses do grupo',
        after: 'Natureza, Cultura e museus, História, Aventura, Gastronomia',
      },
    ]);
  });

  it('extracts proposed travelers for createTrip and effective headcount without before', () => {
    const create = item({
      command: { action: 'createTrip' },
      before: {},
      after: {
        name: 'Petrópolis',
        effectiveTravelerCount: 3,
        profile: { travelerCount: null, tripInterests: [] },
        travelers: [
          { name: 'Lucas', ageGroup: 'adult', reused: true },
          {
            name: 'Carlos',
            ageGroup: 'adult',
            preferredPace: 'relaxed',
            mobilityAccessibility: 'limited_walking',
            travelInterests: ['history'],
            notes: '50+',
            reused: false,
            saveForFuture: true,
          },
        ],
      },
    });
    expect(describeChanges(create, t)).toEqual([{ label: 'Total de viajantes', after: '3' }]);
    expect(proposedTravelers(create, t)).toEqual([
      {
        name: 'Lucas',
        ageGroup: '18 a 59 anos',
        preferredPace: undefined,
        mobilityAccessibility: undefined,
        travelInterests: undefined,
        notes: undefined,
        reused: true,
        saveForFuture: false,
      },
      {
        name: 'Carlos',
        ageGroup: '18 a 59 anos',
        preferredPace: 'Tranquilo',
        mobilityAccessibility: 'Caminhadas curtas',
        travelInterests: 'História',
        notes: '50+',
        reused: false,
        saveForFuture: true,
      },
    ]);
  });

  it('shows a move as original and new date, with conflicts', () => {
    const move = item({
      command: { action: 'moveActivities' },
      before: { title: 'Praia', startDate: '2027-03-10', startTime: '09:00:00' },
      after: { destinationDate: '2027-03-11', conflicts: ['a1'] },
    });
    expect(describeChanges(move, t)[0]).toEqual({
      label: 'Data',
      before: '10 de mar 2027',
      after: '11 de mar 2027',
    });
    expect(moveConflicts(move)).toEqual(['a1']);
  });
});

describe('batch and deletion', () => {
  it('allows deciding all only for several pending non-deletion items', () => {
    const card = (items: ProposalItem[]): ProposalBlock => ({
      type: 'proposal',
      id: 'p',
      revision: 1,
      items,
    });
    expect(canDecideAll(card([item({}), item({})]))).toBe(true);
    expect(canDecideAll(card([item({}), item({}, 'confirmed')]))).toBe(false);
  });

  it('reads the impact of a trip deletion', () => {
    const deletion = item({
      command: { action: 'deleteTrip' },
      before: {
        name: 'Recife',
        startDate: '2027-03-10',
        endDate: '2027-03-12',
        activities: [
          ['a', 'Praia'],
          ['b', 'Museu'],
        ],
        conversationCount: 1,
        messageCount: 7,
      },
    });
    expect(tripDeletionImpact(deletion, t)).toEqual({
      name: 'Recife',
      period: '10 de mar 2027 a 12 de mar 2027',
      activityCount: 2,
      conversationCount: 1,
      messageCount: 7,
    });
  });
});

describe('readableDates', () => {
  it('writes ISO days the way travelers read them', () => {
    expect(readableDates('2027-06-15')).toBe('15 de jun 2027');
    expect(readableDates('Passeio, 2027-04-13 ou 2027-04-14')).toBe(
      'Passeio, 13 de abr 2027 ou 14 de abr 2027',
    );
  });

  it('leaves text without a valid day alone', () => {
    expect(readableDates('Passeio às 09:00')).toBe('Passeio às 09:00');
    expect(readableDates('2027-02-31')).toBe('2027-02-31');
  });

  it('describes createExpense, updateExpense, and deleteExpense changes', () => {
    const createExpense = item({
      command: { action: 'createExpense' },
      before: {},
      after: {
        title: 'Combustível e pedágios',
        category: 'TRANSPORTATION',
        cost: { amount: '640.00', currency: 'BRL' },
        notes: 'Onix 1.0',
      },
    });
    expect(itemTitle(createExpense, t)).toBe('Combustível e pedágios');
    expect(describeChanges(createExpense, t)).toEqual([
      { label: 'Categoria', after: 'Transporte' },
      { label: 'Notas', after: 'Onix 1.0' },
      { label: 'Valor', after: expect.stringMatching(/R\$\s*640,00 \(BRL\)/) },
    ]);

    const updateExpense = item({
      command: { action: 'updateExpense' },
      before: {
        title: 'Combustível e pedágios',
        category: 'TRANSPORTATION',
        cost: { amount: '535.00', currency: 'BRL' },
      },
      after: {
        title: 'Combustível e pedágios',
        category: 'TRANSPORTATION',
        cost: { amount: '640.00', currency: 'BRL' },
      },
    });
    expect(describeChanges(updateExpense, t)).toEqual([
      {
        label: 'Valor',
        before: expect.stringMatching(/R\$\s*535,00 \(BRL\)/),
        after: expect.stringMatching(/R\$\s*640,00 \(BRL\)/),
      },
    ]);

    const deleteExpense = item({
      command: { action: 'deleteExpense' },
      before: {
        title: 'Seguro viagem',
        category: 'OTHER',
        cost: { amount: '95.00', currency: 'BRL' },
      },
      after: {},
    });
    expect(itemTitle(deleteExpense, t)).toBe('Seguro viagem');
    expect(describeChanges(deleteExpense, t)).toEqual([
      { label: 'Categoria', after: 'Outro' },
      { label: 'Valor', after: expect.stringMatching(/R\$\s*95,00 \(BRL\)/) },
    ]);
  });

  it('formats dates and currency in both pt-BR and en', () => {
    expect(formatDay('2027-07-17', 'pt-BR')).toBe('17 de jul 2027');
    expect(formatDay('2027-07-17', 'en')).toBe('Jul 17, 2027');

    expect(readableDates('2027-06-15', 'en')).toBe('Jun 15, 2027');

    const edit = item({
      command: { action: 'updateTrip' },
      before: { startDate: '2027-07-17', cost: { amount: '90.00', currency: 'BRL' } },
      after: { startDate: '2027-07-12', cost: { amount: '185.50', currency: 'BRL' } },
    });
    expect(describeChanges(edit, en, 'en')).toEqual([
      { label: 'Start', before: 'Jul 17, 2027', after: 'Jul 12, 2027' },
      { label: 'Activity cost', before: 'R$90.00 (BRL)', after: 'R$185.50 (BRL)' },
    ]);

    const deletion = item({
      command: { action: 'deleteTrip' },
      before: { name: 'Recife', startDate: '2027-03-10', endDate: '2027-03-12', activities: [] },
    });
    expect(tripDeletionImpact(deletion, en, 'en').period).toBe('Mar 10, 2027 to Mar 12, 2027');

    applyLocale('en');
    expect(formatDay('2027-07-17')).toBe('Jul 17, 2027');
  });
});
