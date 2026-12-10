import { format, isValid, parseISO } from 'date-fns';
import type { TFunction } from 'i18next';
import { getDateFnsLocale, getIntlLocale } from '@/shared/i18n/formatting';
import { getActiveLocale, i18next } from '@/shared/i18n/i18n';
import type { AppLocale } from '@/shared/i18n/locales';
import { getProfileOptions, travelerInterestOption } from '@/features/profile';
import {
  ACTIVITY_STATUSES,
  countryDisplayName,
  getActivityCategories,
  getActivityStatusLabel,
  getTripProfileOptions,
  type SharedActivityMove,
} from '@/features/trips';
import { formatBudgetAmount } from '@/shared/format/budget-amount';
import type { JsonRecord, ProposalBlock, ProposalItem } from './atlas-types';

const FIELD_LABELS = {
  name: 'fields.name',
  title: 'fields.title',
  description: 'fields.description',
  country: 'fields.country',
  destinations: 'fields.destinations',
  startDate: 'fields.startDate',
  endDate: 'fields.endDate',
  startTime: 'fields.startTime',
  endTime: 'fields.endTime',
  type: 'fields.category',
  category: 'fields.category',
  subType: 'fields.subType',
  place: 'fields.place',
  notes: 'fields.notes',
  ageGroup: 'fields.ageGroup',
  status: 'fields.status',
  cost: 'fields.cost',
  travelerCount: 'fields.travelerCount',
  groupComposition: 'fields.groupComposition',
  budgetTier: 'fields.budgetTier',
  pace: 'fields.pace',
  tripInterests: 'fields.tripInterests',
  groupConstraints: 'fields.groupConstraints',
  birthDate: 'fields.birthDate',
  mobilityAccessibility: 'fields.mobilityAccessibility',
  mobilityAccessibilityNote: 'fields.mobilityAccessibilityNote',
  travelInterests: 'fields.travelInterests',
  preferredPace: 'fields.preferredPace',
  saveForFuture: 'fields.saveForFuture',
} as const;

const PROPOSAL_FIELDS = Object.keys(FIELD_LABELS) as (keyof typeof FIELD_LABELS)[];

type LabelOption = { readonly value: string; readonly label: string };

function optionLabel(options: readonly LabelOption[], value: string) {
  return options.find((option) => option.value === value)?.label;
}

function activityCategoryLabel(value: string, _record: JsonRecord, locale: AppLocale) {
  return optionLabel(getActivityCategories(locale), value);
}

/** Searches the record's category, or every category when the record carries none. */
function activitySubTypeLabel(value: string, record: JsonRecord, locale: AppLocale) {
  const type = typeof record.type === 'string' ? record.type.toLowerCase() : undefined;
  return getActivityCategories(locale)
    .filter((category) => !type || category.value === type)
    .flatMap((category) => category.subTypes)
    .find((subType) => subType.value === value)?.label;
}

/**
 * Value labels per field, taken from the option lists the forms show, so a proposal reads like
 * the form it replaces; the same value (e.g. `other`) can mean different things per field.
 */
const FIELD_VALUE_LABELS: Record<
  string,
  (value: string, record: JsonRecord, locale: AppLocale) => string | undefined
> = {
  status: (value, _, locale) => {
    const status = ACTIVITY_STATUSES.find((candidate) => candidate === value);
    return status ? getActivityStatusLabel(status, locale) : undefined;
  },
  type: activityCategoryLabel,
  category: activityCategoryLabel,
  subType: activitySubTypeLabel,
  ageGroup: (value, _, locale) =>
    optionLabel(getProfileOptions(i18next.getFixedT(locale, 'profile')).age, value),
  groupComposition: (value, _, locale) =>
    optionLabel(getTripProfileOptions(locale).groupComposition, value),
  budgetTier: (value, _, locale) => optionLabel(getTripProfileOptions(locale).budgetTier, value),
  pace: (value, _, locale) => optionLabel(getTripProfileOptions(locale).pace, value),
  preferredPace: (value, _, locale) =>
    optionLabel(getProfileOptions(i18next.getFixedT(locale, 'profile')).pace, value),
  mobilityAccessibility: (value, _, locale) =>
    optionLabel(getProfileOptions(i18next.getFixedT(locale, 'profile')).mobility, value),
  tripInterests: (value, _, locale) =>
    getTripProfileOptions(locale).interests.find(({ id }) => id === value)?.label,
  travelInterests: (value, _, locale) => {
    const interest = travelerInterestOption(value, locale);
    if (!interest) return undefined;
    return getProfileOptions(i18next.getFixedT(locale, 'profile')).interests.find(
      ({ id }) => id === interest.id,
    )?.label;
  },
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
  t: TFunction<'assistant'>,
  locale: AppLocale,
  field?: string,
  record: JsonRecord = {},
): string {
  if (isEmpty(value)) return '—';
  if (Array.isArray(value))
    return value.map((entry) => formatValue(entry, t, locale, field, record)).join(', ');
  if (typeof value === 'object') {
    const nested = value as JsonRecord;
    if (field === 'country' && typeof nested.code === 'string' && typeof nested.name === 'string') {
      return countryDisplayName({ code: nested.code, name: nested.name }, locale);
    }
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
    if (
      DATE.test(value) &&
      ['startDate', 'endDate', 'birthDate', 'destinationDate'].includes(field ?? '')
    ) {
      return isValid(parseISO(value)) ? formatDay(value, locale) : value;
    }
    if (field === 'startTime' || field === 'endTime') {
      const time = TIME.exec(value);
      if (time) {
        const parsed = parseISO(`2000-01-01T${time[1]}`);
        return isValid(parsed) ? format(parsed, 'p', { locale: getDateFnsLocale(locale) }) : value;
      }
    }
    // Previews carry enum names as the API serializes them (e.g. `FOOD`).
    return (field && FIELD_VALUE_LABELS[field]?.(value.toLowerCase(), record, locale)) ?? value;
  }
  if (typeof value === 'boolean') return t(value ? 'proposal.yes' : 'proposal.no');
  return typeof value === 'number' ? value.toLocaleString(getIntlLocale(locale)) : String(value);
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
  t: TFunction<'assistant'>,
  locale: AppLocale = getActiveLocale(),
): ProposalChange[] {
  const { action } = item.preview.command;
  const before = fields(item.preview.before);
  const after = fields(item.preview.after);
  if (action === 'moveActivities') {
    const changes: ProposalChange[] = [
      {
        label: t('fields.date'),
        before: formatValue(before.startDate, t, locale, 'startDate'),
        after: formatValue(after.destinationDate, t, locale, 'destinationDate'),
      },
    ];
    if (!isEmpty(before.startTime)) {
      changes.push({
        label: t('fields.time'),
        after: formatValue(before.startTime, t, locale, 'startTime'),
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
  const changes = PROPOSAL_FIELDS.flatMap((key): ProposalChange[] => {
    if (changesRoster && key === 'travelerCount') return [];
    const label =
      key === 'travelerCount' &&
      (action === 'createTrip' || after.effectiveTravelerCount !== undefined)
        ? t('fields.unnamedTravelers')
        : key === 'cost' && action.endsWith('Expense')
          ? t('fields.amount')
          : t(FIELD_LABELS[key]);
    if (isDelete || isCreate) {
      const sameDay = key === 'endDate' && source.endDate === source.startDate;
      if (action === 'addTraveler' && key === 'saveForFuture' && source[key] !== true) {
        return [];
      }
      return isEmpty(source[key]) || key === 'title' || key === 'name' || sameDay
        ? []
        : [{ label, after: formatValue(source[key], t, locale, key, source) }];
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
        before: formatValue(before[key], t, locale, key, before),
        after: formatValue(after[key], t, locale, key, after),
      },
    ];
  });
  if (changesRoster && (before.travelerCount !== undefined || after.travelerCount !== undefined)) {
    changes.push({
      label: t('fields.totalTravelers'),
      before:
        before.travelerCount === after.travelerCount
          ? undefined
          : formatValue(before.travelerCount, t, locale),
      after: formatValue(after.travelerCount, t, locale),
    });
  }
  if (
    after.effectiveTravelerCount !== undefined &&
    before.effectiveTravelerCount !== after.effectiveTravelerCount
  ) {
    changes.push({
      label: t('fields.totalTravelers'),
      ...(isCreate ? {} : { before: formatValue(before.effectiveTravelerCount, t, locale) }),
      after: formatValue(after.effectiveTravelerCount, t, locale),
    });
  }
  if (
    action === 'updateTrip' &&
    typeof after.shiftedActivitiesCount === 'number' &&
    after.shiftedActivitiesCount > 0
  ) {
    changes.push({
      label: t('fields.itinerary'),
      after: t('proposal.shifted', { count: after.shiftedActivitiesCount }),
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

function optionalValue(
  record: JsonRecord,
  field: string,
  t: TFunction<'assistant'>,
  locale: AppLocale,
): string | undefined {
  return isEmpty(record[field]) ? undefined : formatValue(record[field], t, locale, field, record);
}

/** Named travelers included in a trip creation proposal, formatted for review. */
export function proposedTravelers(
  item: ProposalItem,
  t: TFunction<'assistant'>,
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
        ageGroup: optionalValue(record, 'ageGroup', t, locale),
        preferredPace: optionalValue(record, 'preferredPace', t, locale),
        mobilityAccessibility: optionalValue(record, 'mobilityAccessibility', t, locale),
        travelInterests: optionalValue(record, 'travelInterests', t, locale),
        notes: isEmpty(record.notes) ? undefined : String(record.notes),
        reused: record.reused === true,
        saveForFuture: record.saveForFuture === true,
      },
    ];
  });
}

export function itemTitle(item: ProposalItem, t: TFunction<'assistant'>): string {
  const { before, after } = item.preview;
  const title = after?.title ?? after?.name ?? before?.title ?? before?.name;
  return typeof title === 'string' && title ? title : t(`actions.${item.preview.command.action}`);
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
  t: TFunction<'assistant'>,
  locale: AppLocale = getActiveLocale(),
): TripDeletionImpact {
  const before = item.preview.before ?? {};
  const activities = Array.isArray(before.activities) ? before.activities.length : 0;
  const start = typeof before.startDate === 'string' ? formatDay(before.startDate, locale) : '';
  const end = typeof before.endDate === 'string' ? formatDay(before.endDate, locale) : '';
  return {
    name: typeof before.name === 'string' ? before.name : t('deletion.trip'),
    period: start && end ? t('proposal.dateRange', { start, end }) : '',
    activityCount: activities,
    conversationCount: Number(before.conversationCount ?? 0),
    messageCount: Number(before.messageCount ?? 0),
  };
}
