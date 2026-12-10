import type { TFunction } from 'i18next';
import {
  Accessibility,
  Baby,
  Compass,
  Flame,
  Footprints,
  HeartHandshake,
  Landmark,
  Leaf,
  Mountain,
  Music,
  Palette,
  ShoppingBag,
  Sparkles,
  Sun,
  Trees,
  Users,
  Utensils,
  Waves,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Controller, type Control, type FieldErrors, type UseFormRegister } from 'react-hook-form';
import { Button, Field, Input, Textarea, cn } from '@/shared/ui';
import type { MobilityAccessibility, TravelPace } from '../api/profile-api';
import {
  MAX_MOBILITY_NOTE_LENGTH,
  MAX_TRAVEL_INTERESTS,
  MIN_BIRTH_DATE_ISO,
  type ProfileFormValues,
} from '../model/profile-form-schema';
import { getProfileOptions } from '../model/profile-options';
import { travelerInterestOption } from '../model/traveler-preferences';

const MOBILITY_ICONS: Record<MobilityAccessibility, LucideIcon> = {
  none: Footprints,
  limited_walking: Compass,
  wheelchair: Accessibility,
  stroller: Baby,
  other: HeartHandshake,
};

const INTEREST_ICONS: Record<string, LucideIcon> = {
  nature: Trees,
  gastronomy: Utensils,
  culture: Palette,
  history: Landmark,
  beaches: Waves,
  adventure: Mountain,
  shopping: ShoppingBag,
  family: Users,
  wellness: Sparkles,
  nightlife: Music,
};

const PACE_ICONS: Record<TravelPace, LucideIcon> = {
  relaxed: Leaf,
  balanced: Sun,
  intense: Flame,
};

const FOCUS_RING_CLASS =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-text focus-visible:ring-offset-2 focus-visible:ring-offset-bg-canvas';

const RADIO_FOCUS_RING_CLASS =
  'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent-text has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-bg-canvas';

export function PreferenceRadioCards<Value extends string>({
  label,
  options,
  icons,
  value,
  disabled,
  vertical = false,
  onBlur,
  onChange,
}: {
  label: string;
  options: readonly { value: Value; label: string; description?: string }[];
  icons: Record<Value, LucideIcon>;
  value: string;
  disabled?: boolean;
  vertical?: boolean;
  onBlur?: () => void;
  onChange: (value: Value) => void;
}) {
  const name = useId();

  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn('grid', vertical ? 'gap-3 sm:grid-cols-3' : 'gap-2.5 sm:grid-cols-2')}
    >
      {options.map((option) => {
        const Icon: LucideIcon = icons[option.value];
        const selected = value === option.value;
        return (
          <label
            key={option.value}
            className={cn(
              'flex min-h-11 w-full cursor-pointer items-start rounded-xl border text-left transition-colors duration-150 motion-reduce:transition-none',
              vertical ? 'flex-col gap-2 p-4' : 'items-center gap-3 px-4 py-3',
              RADIO_FOCUS_RING_CLASS,
              selected
                ? 'border-accent-solid bg-accent-soft text-text-primary'
                : 'border-border-subtle bg-bg-elevated/60 text-text-primary hover:border-border-strong hover:bg-bg-elevated',
            )}
          >
            <input
              type="radio"
              className="sr-only"
              name={name}
              value={option.value}
              checked={selected}
              disabled={disabled}
              onBlur={onBlur}
              onChange={() => onChange(option.value)}
            />
            <span
              aria-hidden="true"
              className={cn(
                'flex shrink-0 items-center justify-center rounded-lg',
                vertical ? 'size-9' : 'size-8',
                selected
                  ? 'bg-accent-solid text-accent-foreground'
                  : 'bg-bg-surface text-text-secondary',
              )}
            >
              <Icon className="size-4" aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className={cn('block text-sm', vertical ? 'font-semibold' : 'font-medium')}>
                {option.label}
              </span>
              {option.description && (
                <span className="mt-0.5 block text-xs leading-relaxed text-text-secondary">
                  {option.description}
                </span>
              )}
            </span>
          </label>
        );
      })}
    </div>
  );
}

export function profileValidationMessage(t: TFunction<'profile'>, key?: string) {
  switch (key) {
    case undefined:
      return undefined;
    case 'validation.birthDate':
    case 'validation.birthDateFuture':
      return t(key);
    case 'validation.birthDateMin':
      return t(key, { year: MIN_BIRTH_DATE_ISO.slice(0, 4) });
    case 'validation.mobilityNoteLength':
      return t(key, { max: MAX_MOBILITY_NOTE_LENGTH });
    case 'validation.interestsLength':
      return t(key, { max: MAX_TRAVEL_INTERESTS });
    default:
      return t('validation.invalid');
  }
}

export interface BirthAndMobilityFieldsProps {
  register: UseFormRegister<ProfileFormValues>;
  control: Control<ProfileFormValues>;
  errors: FieldErrors<ProfileFormValues>;
  idPrefix?: string;
  noteValue: string;
  todayIso: string;
  disabled?: boolean;
}

export function BirthAndMobilityFields({
  register,
  control,
  errors,
  idPrefix,
  noteValue,
  todayIso,
  disabled = false,
}: BirthAndMobilityFieldsProps) {
  const { t } = useTranslation('profile');
  return (
    <div className="space-y-6">
      <Field
        label={t('fields.birthDate')}
        htmlFor={idPrefix && `${idPrefix}-birthDate`}
        hint={t('fields.birthDateHint')}
        error={profileValidationMessage(t, errors.birthDate?.message)}
        className="max-w-xs"
      >
        <Input
          type="date"
          min={MIN_BIRTH_DATE_ISO}
          max={todayIso}
          disabled={disabled}
          {...register('birthDate')}
        />
      </Field>

      <Controller
        name="mobilityAccessibility"
        control={control}
        render={({ field }) => (
          <MobilityChoices
            id={idPrefix && `${idPrefix}-mobilityAccessibility`}
            value={field.value}
            error={profileValidationMessage(t, errors.mobilityAccessibility?.message)}
            disabled={disabled}
            onBlur={field.onBlur}
            onChange={field.onChange}
          />
        )}
      />

      <Field
        label={t('fields.mobilityNote')}
        htmlFor={idPrefix && `${idPrefix}-mobilityAccessibilityNote`}
        hint={t('fields.mobilityNoteHint', {
          length: noteValue.length,
          max: MAX_MOBILITY_NOTE_LENGTH,
        })}
        error={profileValidationMessage(t, errors.mobilityAccessibilityNote?.message)}
      >
        <Textarea
          rows={3}
          maxLength={MAX_MOBILITY_NOTE_LENGTH}
          placeholder={t('fields.mobilityNoteExample')}
          disabled={disabled}
          {...register('mobilityAccessibilityNote')}
        />
      </Field>
    </div>
  );
}

export function MobilityChoices({
  id,
  value,
  disabled,
  optional = false,
  error,
  onBlur,
  onChange,
}: {
  id?: string;
  value: MobilityAccessibility;
  disabled?: boolean;
  optional?: boolean;
  error?: string;
  onBlur?: () => void;
  onChange: (value: MobilityAccessibility) => void;
}) {
  const { t } = useTranslation('profile');
  const errorId = useId();
  const { mobility } = getProfileOptions(t);
  const options = optional
    ? mobility.map((option) =>
        option.value === 'none'
          ? {
              ...option,
              label: t('options.age.none'),
              description: t('fields.mobilityUnspecified'),
            }
          : option,
      )
    : mobility;
  return (
    <fieldset
      id={id}
      tabIndex={id ? -1 : undefined}
      aria-describedby={error ? errorId : undefined}
      className="space-y-3"
    >
      <legend className="text-sm font-medium text-text-primary">{t('fields.mobility')}</legend>
      {!optional && <p className="text-xs text-text-secondary">{t('fields.mobilityHint')}</p>}
      <PreferenceRadioCards
        label={t('fields.mobility')}
        options={options}
        icons={MOBILITY_ICONS}
        value={value}
        disabled={disabled}
        onBlur={onBlur}
        onChange={onChange}
      />
      {error && (
        <p id={errorId} role="alert" className="text-xs font-medium text-danger">
          {error}
        </p>
      )}
    </fieldset>
  );
}

export interface TravelInterestsFieldsProps {
  control: Control<ProfileFormValues>;
  errors: FieldErrors<ProfileFormValues>;
  idPrefix?: string;
  disabled?: boolean;
}

export function TravelInterestsFields({
  control,
  errors,
  idPrefix,
  disabled = false,
}: TravelInterestsFieldsProps) {
  const { t } = useTranslation('profile');
  const errorId = useId();
  const error = profileValidationMessage(t, errors.travelInterests?.message);
  return (
    <fieldset
      id={idPrefix && `${idPrefix}-travelInterests`}
      tabIndex={idPrefix ? -1 : undefined}
      className="space-y-3"
      disabled={disabled}
      aria-describedby={error ? errorId : undefined}
    >
      <legend className="text-sm font-medium text-text-primary">{t('fields.interests')}</legend>
      <p className="text-xs text-text-secondary">{t('fields.interestsHint')}</p>

      <Controller
        name="travelInterests"
        control={control}
        render={({ field }) => (
          <TravelInterestChoices
            values={field.value.flatMap((interest) => travelerInterestOption(interest)?.id ?? [])}
            disabled={disabled}
            onToggle={(id) =>
              field.onChange(
                field.value.some((item) => travelerInterestOption(item)?.id === id)
                  ? field.value.filter((item) => travelerInterestOption(item)?.id !== id)
                  : [...field.value, id],
              )
            }
          />
        )}
      />

      {error ? (
        <p id={errorId} role="alert" className="text-xs font-medium text-danger">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}

export function TravelInterestChoices({
  values,
  disabled,
  onToggle,
}: {
  values: readonly string[];
  disabled?: boolean;
  onToggle: (id: string) => void;
}) {
  const { t } = useTranslation('profile');
  return (
    <div className="flex flex-wrap gap-2.5">
      {getProfileOptions(t).interests.map((option) => {
        const Icon = INTEREST_ICONS[option.id] ?? Zap;
        const isSelected = values.includes(option.id);
        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={isSelected}
            disabled={disabled}
            onClick={() => onToggle(option.id)}
            className={cn(
              'inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition-colors duration-150 motion-reduce:transition-none disabled:opacity-50',
              FOCUS_RING_CLASS,
              isSelected
                ? 'border-accent-solid bg-accent-soft text-accent-text'
                : 'border-border-strong bg-bg-elevated/70 text-text-primary hover:border-text-secondary/50 hover:bg-bg-elevated',
            )}
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export interface TravelPaceFieldsProps {
  control: Control<ProfileFormValues>;
  errors: FieldErrors<ProfileFormValues>;
  idPrefix?: string;
  disabled?: boolean;
}

export function TravelPaceFields({
  control,
  errors,
  idPrefix,
  disabled = false,
}: TravelPaceFieldsProps) {
  const { t } = useTranslation('profile');
  return (
    <Controller
      name="preferredPace"
      control={control}
      render={({ field }) => (
        <TravelPaceChoices
          id={idPrefix && `${idPrefix}-preferredPace`}
          value={field.value}
          disabled={disabled}
          error={profileValidationMessage(t, errors.preferredPace?.message)}
          onBlur={field.onBlur}
          onChange={field.onChange}
        />
      )}
    />
  );
}

export function TravelPaceChoices({
  id,
  value,
  disabled,
  error,
  onBlur,
  onChange,
}: {
  id?: string;
  value: TravelPace | '';
  disabled?: boolean;
  error?: string;
  onBlur?: () => void;
  onChange: (value: TravelPace | '') => void;
}) {
  const { t } = useTranslation('profile');
  const errorId = useId();
  return (
    <fieldset
      id={id}
      tabIndex={id ? -1 : undefined}
      aria-describedby={error ? errorId : undefined}
      className="space-y-3"
    >
      <legend className="text-sm font-medium text-text-primary">{t('fields.pace')}</legend>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-text-secondary">{t('fields.paceHint')}</p>
        {value && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={disabled}
            onClick={() => onChange('')}
          >
            {t('fields.clearPace')}
          </Button>
        )}
      </div>
      <PreferenceRadioCards
        label={t('fields.pace')}
        options={getProfileOptions(t).pace}
        icons={PACE_ICONS}
        value={value}
        disabled={disabled}
        vertical
        onBlur={onBlur}
        onChange={onChange}
      />
      {error && (
        <p id={errorId} role="alert" className="text-xs font-medium text-danger">
          {error}
        </p>
      )}
    </fieldset>
  );
}
