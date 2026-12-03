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
import { Controller, type Control, type FieldErrors, type UseFormRegister } from 'react-hook-form';
import { Button, Field, Input, Textarea, cn } from '@/shared/ui';
import type { MobilityAccessibility, TravelPace } from '../api/profile-api';
import {
  MAX_MOBILITY_NOTE_LENGTH,
  MIN_BIRTH_DATE_ISO,
  type ProfileFormValues,
} from '../model/profile-form-schema';
import {
  MOBILITY_ACCESSIBILITY_OPTIONS,
  TRAVEL_INTEREST_OPTIONS,
  TRAVEL_PACE_OPTIONS,
} from '../model/profile-options';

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
  return (
    <div className="space-y-6">
      <Field
        label="Data de nascimento (opcional)"
        htmlFor={idPrefix && `${idPrefix}-birthDate`}
        hint="Ajuda a sugerir passeios e ritmos mais adequados para você."
        error={errors.birthDate?.message}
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
            disabled={disabled}
            onBlur={field.onBlur}
            onChange={field.onChange}
          />
        )}
      />

      <Field
        label="Observação sobre mobilidade ou acessibilidade (opcional)"
        htmlFor={idPrefix && `${idPrefix}-mobilityAccessibilityNote`}
        hint={`Conte detalhes como preferência por elevadores ou pausas (${noteValue.length}/${MAX_MOBILITY_NOTE_LENGTH}).`}
        error={errors.mobilityAccessibilityNote?.message}
      >
        <Textarea
          rows={3}
          maxLength={MAX_MOBILITY_NOTE_LENGTH}
          placeholder="Ex.: evitar muitas escadas e longas caminhadas seguidas"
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
  onBlur,
  onChange,
}: {
  id?: string;
  value: MobilityAccessibility;
  disabled?: boolean;
  optional?: boolean;
  onBlur?: () => void;
  onChange: (value: MobilityAccessibility) => void;
}) {
  const options = optional
    ? MOBILITY_ACCESSIBILITY_OPTIONS.map((option) =>
        option.value === 'none'
          ? {
              ...option,
              label: 'Não informada',
              description: 'Sem necessidade de mobilidade registrada.',
            }
          : option,
      )
    : MOBILITY_ACCESSIBILITY_OPTIONS;
  return (
    <fieldset id={id} tabIndex={id ? -1 : undefined} className="space-y-3">
      <legend className="text-sm font-medium text-text-primary">Mobilidade e acessibilidade</legend>
      {!optional && (
        <p className="text-xs text-text-secondary">
          Selecione o nível que melhor descreve suas necessidades durante os passeios.
        </p>
      )}
      <PreferenceRadioCards
        label="Mobilidade e acessibilidade"
        options={options}
        icons={MOBILITY_ICONS}
        value={value}
        disabled={disabled}
        onBlur={onBlur}
        onChange={onChange}
      />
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
  return (
    <fieldset
      id={idPrefix && `${idPrefix}-travelInterests`}
      tabIndex={idPrefix ? -1 : undefined}
      className="space-y-3"
      disabled={disabled}
    >
      <legend className="text-sm font-medium text-text-primary">
        Interesses e estilo de viagem
      </legend>
      <p className="text-xs text-text-secondary">
        Escolha os temas que mais combinam com as suas viagens (pode marcar vários).
      </p>

      <Controller
        name="travelInterests"
        control={control}
        render={({ field }) => (
          <TravelInterestChoices
            values={field.value}
            disabled={disabled}
            onToggle={(id) =>
              field.onChange(
                field.value.includes(id)
                  ? field.value.filter((item) => item !== id)
                  : [...field.value, id],
              )
            }
          />
        )}
      />

      {errors.travelInterests?.message ? (
        <p role="alert" className="text-xs font-medium text-danger">
          {errors.travelInterests.message}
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
  return (
    <div className="flex flex-wrap gap-2.5">
      {TRAVEL_INTEREST_OPTIONS.map((option) => {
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
  return (
    <Controller
      name="preferredPace"
      control={control}
      render={({ field }) => (
        <TravelPaceChoices
          id={idPrefix && `${idPrefix}-preferredPace`}
          value={field.value}
          disabled={disabled}
          error={errors.preferredPace?.message}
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
  return (
    <fieldset id={id} tabIndex={id ? -1 : undefined} className="space-y-3">
      <legend className="text-sm font-medium text-text-primary">Ritmo preferido</legend>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-text-secondary">Define o ritmo de atividades ao longo do dia.</p>
        {value && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={disabled}
            onClick={() => onChange('')}
          >
            Limpar ritmo
          </Button>
        )}
      </div>
      <PreferenceRadioCards
        label="Ritmo preferido"
        options={TRAVEL_PACE_OPTIONS}
        icons={PACE_ICONS}
        value={value}
        disabled={disabled}
        vertical
        onBlur={onBlur}
        onChange={onChange}
      />
      {error && (
        <p role="alert" className="text-xs font-medium text-danger">
          {error}
        </p>
      )}
    </fieldset>
  );
}
