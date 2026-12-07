import { format, isValid, parseISO } from 'date-fns';
import { getDateFnsLocale } from '@/shared/i18n/formatting';
import { getActiveLocale } from '@/shared/i18n/i18n';
import type { AppLocale } from '@/shared/i18n/locales';
import {
  MOBILITY_ACCESSIBILITY_OPTIONS,
  TRAVEL_PACE_OPTIONS,
  TRAVELER_AGE_OPTIONS,
  travelerInterestOption,
} from '@/features/profile';
import {
  ACTIVITY_CATEGORIES,
  ACTIVITY_STATUS_LABELS,
  BUDGET_TIER_OPTIONS,
  GROUP_COMPOSITION_OPTIONS,
  TRIP_INTEREST_OPTIONS,
  TRIP_PACE_OPTIONS,
  type SharedActivityMove,
} from '@/features/trips';
import { formatBudgetAmount } from '@/shared/format/budget-amount';
import type { JsonRecord, ProposalAction, ProposalBlock, ProposalItem } from './atlas-types';

export const ACTION_LABELS: Record<ProposalAction, string> = {
  createTrip: 'Criar viagem',
  updateTrip: 'Alterar viagem',
  deleteTrip: 'Excluir viagem',
  addTraveler: 'Adicionar viajante',
  updateTraveler: 'Editar viajante',
  removeTraveler: 'Remover da viagem',
  reuseTraveler: 'Adicionar viajante',
  removeSavedTraveler: 'Remover dos viajantes salvos',
  createActivity: 'Nova atividade',
  updateActivity: 'Alterar atividade',
  deleteActivity: 'Excluir atividade',
  createExpense: 'Novo custo geral',
  updateExpense: 'Alterar custo geral',
  deleteExpense: 'Excluir custo geral',
  moveActivities: 'Mudar de dia',
  updateProfile: 'Atualizar seu perfil',
};

const FIELD_LABELS: Record<string, string> = {
  name: 'Nome',
  title: 'Título',
  description: 'Descrição',
  country: 'País',
  destinations: 'Destinos',
  startDate: 'Início',
  endDate: 'Fim',
  startTime: 'Começa',
  endTime: 'Termina',
  type: 'Categoria',
  category: 'Categoria',
  subType: 'Tipo',
  place: 'Local',
  notes: 'Notas',
  ageGroup: 'Faixa etária',
  status: 'Status',
  cost: 'Custo da atividade',
  travelerCount: 'Viajantes',
  groupComposition: 'Grupo',
  budgetTier: 'Orçamento',
  pace: 'Ritmo do grupo',
  tripInterests: 'Interesses do grupo',
  groupConstraints: 'Restrições',
  birthDate: 'Nascimento',
  mobilityAccessibility: 'Mobilidade',
  mobilityAccessibilityNote: 'Acessibilidade',
  travelInterests: 'Interesses',
  preferredPace: 'Ritmo',
  saveForFuture: 'Salvar na conta',
};

type LabelOption = { readonly value: string; readonly label: string };

function optionLabel(options: readonly LabelOption[]) {
  return (value: string) => options.find((option) => option.value === value)?.label;
}

const activityCategoryLabel = optionLabel(ACTIVITY_CATEGORIES);

/** Searches the record's category, or every category when the record carries none. */
function activitySubTypeLabel(value: string, record: JsonRecord): string | undefined {
  const type = typeof record.type === 'string' ? record.type.toLowerCase() : undefined;
  return ACTIVITY_CATEGORIES.filter((category) => !type || category.value === type)
    .flatMap((category) => category.subTypes)
    .find((subType) => subType.value === value)?.label;
}

/**
 * Value labels per field, taken from the option lists the forms show, so a proposal reads like
 * the form it replaces; the same value (e.g. `other`) can mean different things per field.
 */
const FIELD_VALUE_LABELS: Record<
  string,
  (value: string, record: JsonRecord) => string | undefined
> = {
  status: (value) => (ACTIVITY_STATUS_LABELS as Record<string, string>)[value],
  type: activityCategoryLabel,
  category: activityCategoryLabel,
  subType: activitySubTypeLabel,
  ageGroup: optionLabel(TRAVELER_AGE_OPTIONS),
  groupComposition: optionLabel(GROUP_COMPOSITION_OPTIONS),
  budgetTier: optionLabel(BUDGET_TIER_OPTIONS),
  pace: optionLabel(TRIP_PACE_OPTIONS),
  preferredPace: optionLabel(TRAVEL_PACE_OPTIONS),
  mobilityAccessibility: optionLabel(MOBILITY_ACCESSIBILITY_OPTIONS),
  tripInterests: (value) => TRIP_INTEREST_OPTIONS.find(({ id }) => id === value)?.label,
  travelInterests: (value) => travelerInterestOption(value)?.label,
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^(\d{2}:\d{2})(:\d{2}(\.\d+)?)?$/;

function isEmpty(value: unknown): boolean {
  return (
    value === null ||
    value === undefined ||
    value === '' ||
    (Array.isArray(value) && value.length === 0)
  );
}

export function formatDay(value: string, locale: AppLocale = getActiveLocale()): string {
  const pattern = locale === 'en' ? 'MMM d, yyyy' : "d 'de' MMM yyyy";
  return format(parseISO(value), pattern, { locale: getDateFnsLocale(locale) });
}

/** Writes each ISO day inside free text, such as a choice label, the way travelers read it. */
export function readableDates(text: string, locale: AppLocale = getActiveLocale()): string {
  return text.replace(/\b\d{4}-\d{2}-\d{2}\b/g, (day) =>
    isValid(parseISO(day)) ? formatDay(day, locale) : day,
  );
}

function formatValue(
  value: unknown,
  field?: string,
  record: JsonRecord = {},
  locale: AppLocale = getActiveLocale(),
): string {
  if (isEmpty(value)) return '—';
  if (Array.isArray(value))
    return value.map((entry) => formatValue(entry, field, record, locale)).join(', ');
  if (typeof value === 'object') {
    const nested = value as JsonRecord;
    if (
      typeof nested.currency === 'string' &&
      /^[A-Z]{3}$/.test(nested.currency) &&
      typeof nested.amount === 'string' &&
      /^[0-9]+(?:\.[0-9]{1,4})?$/.test(nested.amount)
    ) {
      return `${formatBudgetAmount(nested.amount, nested.currency, locale)} (${nested.currency})`;
    }
    return String(nested.displayName ?? nested.name ?? '—');
  }
  if (typeof value === 'string') {
    if (DATE.test(value)) return formatDay(value, locale);
    const time = TIME.exec(value);
    if (time) return time[1];
    // Previews carry enum names as the API serializes them (e.g. `FOOD`).
    return (field && FIELD_VALUE_LABELS[field]?.(value.toLowerCase(), record)) ?? value;
  }
  if (typeof value === 'boolean') return value ? 'Sim' : 'Não';
  return String(value);
}

/** Flattens the nested trip profile so its fields read like the others. */
function fields(record: JsonRecord | null | undefined): JsonRecord {
  if (!record) return {};
  const { profile, ...rest } = record;
  return { ...rest, ...(typeof profile === 'object' && profile ? (profile as JsonRecord) : {}) };
}

export interface ProposalChange {
  label: string;
  before?: string;
  after?: string;
}

/** What the item changes, in reading order, with only the fields a traveler recognizes. */
export function describeChanges(
  item: ProposalItem,
  locale: AppLocale = getActiveLocale(),
): ProposalChange[] {
  const { action } = item.preview.command;
  const before = fields(item.preview.before);
  const after = fields(item.preview.after);
  if (action === 'moveActivities') {
    const changes: ProposalChange[] = [
      {
        label: 'Data',
        before: formatValue(before.startDate, undefined, {}, locale),
        after: formatValue(after.destinationDate, undefined, {}, locale),
      },
    ];
    if (!isEmpty(before.startTime)) {
      changes.push({
        label: 'Horário',
        after: formatValue(before.startTime, undefined, {}, locale),
      });
    }
    return changes;
  }
  const isDelete =
    action === 'deleteTrip' ||
    action === 'deleteActivity' ||
    action === 'deleteExpense' ||
    action === 'removeTraveler' ||
    action === 'removeSavedTraveler';
  const isCreate =
    action === 'createTrip' ||
    action === 'createActivity' ||
    action === 'createExpense' ||
    action === 'addTraveler' ||
    action === 'reuseTraveler';
  const source = isDelete ? before : after;
  const changesRoster = action === 'addTraveler' || action === 'removeTraveler';
  const changes = Object.keys(FIELD_LABELS).flatMap((key): ProposalChange[] => {
    if (changesRoster && key === 'travelerCount') return [];
    const label =
      key === 'travelerCount' &&
      (action === 'createTrip' || after.effectiveTravelerCount !== undefined)
        ? 'Viajantes sem nome'
        : key === 'cost' && action.endsWith('Expense')
          ? 'Valor'
          : FIELD_LABELS[key];
    if (isDelete || isCreate) {
      const sameDay = key === 'endDate' && source.endDate === source.startDate;
      if (action === 'addTraveler' && key === 'saveForFuture' && source[key] !== true) {
        return [];
      }
      return isEmpty(source[key]) || key === 'title' || key === 'name' || sameDay
        ? []
        : [{ label, after: formatValue(source[key], key, source, locale) }];
    }
    if (
      !(key in after) ||
      JSON.stringify(before[key] ?? null) === JSON.stringify(after[key] ?? null)
    ) {
      return [];
    }
    return [
      {
        label,
        before: formatValue(before[key], key, before, locale),
        after: formatValue(after[key], key, after, locale),
      },
    ];
  });
  if (changesRoster && (before.travelerCount !== undefined || after.travelerCount !== undefined)) {
    changes.push({
      label: 'Total de viajantes',
      before:
        before.travelerCount === after.travelerCount
          ? undefined
          : formatValue(before.travelerCount, undefined, {}, locale),
      after: formatValue(after.travelerCount, undefined, {}, locale),
    });
  }
  if (
    after.effectiveTravelerCount !== undefined &&
    before.effectiveTravelerCount !== after.effectiveTravelerCount
  ) {
    changes.push({
      label: 'Total de viajantes',
      ...(isCreate
        ? {}
        : { before: formatValue(before.effectiveTravelerCount, undefined, {}, locale) }),
      after: formatValue(after.effectiveTravelerCount, undefined, {}, locale),
    });
  }
  if (
    action === 'updateTrip' &&
    typeof after.shiftedActivitiesCount === 'number' &&
    after.shiftedActivitiesCount > 0
  ) {
    changes.push({
      label: 'Roteiro',
      after:
        after.shiftedActivitiesCount === 1
          ? '1 atividade será deslocada junto'
          : `${after.shiftedActivitiesCount} atividades serão deslocadas juntas`,
    });
  }
  return changes;
}

export interface ProposedTraveler {
  name: string;
  ageGroup?: string;
  preferredPace?: string;
  mobilityAccessibility?: string;
  travelInterests?: string;
  notes?: string;
  reused: boolean;
  saveForFuture: boolean;
}

function optionalValue(record: JsonRecord, field: string, locale: AppLocale): string | undefined {
  return isEmpty(record[field]) ? undefined : formatValue(record[field], field, record, locale);
}

/** Named travelers included in a trip creation proposal, formatted for review. */
export function proposedTravelers(
  item: ProposalItem,
  locale: AppLocale = getActiveLocale(),
): ProposedTraveler[] {
  if (item.preview.command.action !== 'createTrip') return [];
  const raw = item.preview.after?.travelers;
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((entry): ProposedTraveler[] => {
    if (!entry || typeof entry !== 'object') return [];
    const record = entry as JsonRecord;
    const name = typeof record.name === 'string' ? record.name.trim() : '';
    if (!name) return [];
    return [
      {
        name,
        ageGroup: optionalValue(record, 'ageGroup', locale),
        preferredPace: optionalValue(record, 'preferredPace', locale),
        mobilityAccessibility: optionalValue(record, 'mobilityAccessibility', locale),
        travelInterests: optionalValue(record, 'travelInterests', locale),
        notes: isEmpty(record.notes) ? undefined : String(record.notes),
        reused: record.reused === true,
        saveForFuture: record.saveForFuture === true,
      },
    ];
  });
}

export function itemTitle(item: ProposalItem): string {
  const { before, after } = item.preview;
  const title = after?.title ?? after?.name ?? before?.title ?? before?.name;
  return typeof title === 'string' && title ? title : ACTION_LABELS[item.preview.command.action];
}

/** Activity ids this move would overlap; empty for other actions. */
export function moveConflicts(item: ProposalItem): string[] {
  const conflicts = item.preview.after?.conflicts;
  return Array.isArray(conflicts) ? conflicts.map(String) : [];
}

export function confirmedActivityMoves(
  card: ProposalBlock,
  itemIds: string[],
): SharedActivityMove[] {
  return card.items.flatMap(({ id, status, preview }) => {
    if (
      status !== 'confirmed' ||
      preview.command.action !== 'moveActivities' ||
      !itemIds.includes(id)
    ) {
      return [];
    }

    const { title, startDate, startTime, endTime } = preview.before ?? {};
    const destinationDate = preview.after?.destinationDate;
    if (
      typeof title !== 'string' ||
      typeof startDate !== 'string' ||
      typeof destinationDate !== 'string'
    ) {
      return [];
    }

    return [
      {
        title,
        sourceDate: startDate,
        destinationDate,
        startTime: typeof startTime === 'string' ? startTime.slice(0, 5) : null,
        endTime: typeof endTime === 'string' ? endTime.slice(0, 5) : null,
      },
    ];
  });
}

export function pendingItems(card: ProposalBlock): ProposalItem[] {
  return card.items.filter((item) => item.status === 'pending');
}

/** "Confirmar todas" applies only to several pending items, never to a trip deletion. */
export function canDecideAll(card: ProposalBlock): boolean {
  const pending = pendingItems(card);
  return (
    pending.length > 1 && pending.every((item) => item.preview.command.action !== 'deleteTrip')
  );
}

export interface TripDeletionImpact {
  name: string;
  period: string;
  activityCount: number;
  conversationCount: number;
  messageCount: number;
}

export function tripDeletionImpact(
  item: ProposalItem,
  locale: AppLocale = getActiveLocale(),
): TripDeletionImpact {
  const before = item.preview.before ?? {};
  const activities = Array.isArray(before.activities) ? before.activities.length : 0;
  const start = typeof before.startDate === 'string' ? formatDay(before.startDate, locale) : '';
  const end = typeof before.endDate === 'string' ? formatDay(before.endDate, locale) : '';
  return {
    name: typeof before.name === 'string' ? before.name : 'Viagem',
    period: start && end ? `${start} a ${end}` : '',
    activityCount: activities,
    conversationCount: Number(before.conversationCount ?? 0),
    messageCount: Number(before.messageCount ?? 0),
  };
}
