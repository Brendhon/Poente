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

      <fieldset
        id={idPrefix && `${idPrefix}-mobilityAccessibility`}
        tabIndex={idPrefix ? -1 : undefined}
        className="space-y-3"
        disabled={disabled}
      >
        <legend className="text-sm font-medium text-text-primary">
          Mobilidade e acessibilidade
        </legend>
        <p className="text-xs text-text-secondary">
          Selecione o nível que melhor descreve suas necessidades durante os passeios.
        </p>

        <Controller
          name="mobilityAccessibility"
          control={control}
          render={({ field }) => (
            <div
              role="radiogroup"
              aria-label="Mobilidade e acessibilidade"
              className="grid gap-2.5 sm:grid-cols-2"
            >
              {MOBILITY_ACCESSIBILITY_OPTIONS.map((option) => {
                const Icon = MOBILITY_ICONS[option.value];
                const isSelected = field.value === option.value;
                return (
                  <label
                    key={option.value}
                    className={cn(
                      'flex min-h-11 w-full cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 text-left transition-colors duration-150 motion-reduce:transition-none',
                      RADIO_FOCUS_RING_CLASS,
                      isSelected
                        ? 'border-accent-solid bg-accent-soft text-text-primary'
                        : 'border-border-subtle bg-bg-elevated/60 text-text-primary hover:border-border-strong hover:bg-bg-elevated',
                    )}
                  >
                    <input
                      type="radio"
                      className="sr-only"
                      name={field.name}
                      value={option.value}
                      checked={isSelected}
                      disabled={disabled}
                      onBlur={field.onBlur}
                      onChange={() => field.onChange(option.value)}
                    />
                    <span
                      aria-hidden="true"
                      className={cn(
                        'mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
                        isSelected
                          ? 'bg-accent-solid text-accent-foreground'
                          : 'bg-bg-surface text-text-secondary',
                      )}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium text-text-primary">
                        {option.label}
                      </span>
                      <span className="mt-0.5 block text-xs leading-relaxed text-text-secondary">
                        {option.description}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          )}
        />
      </fieldset>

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
        render={({ field }) => {
          const selectedSet = new Set(field.value);

          function toggleInterest(id: string) {
            if (selectedSet.has(id)) {
              field.onChange(field.value.filter((item) => item !== id));
            } else {
              field.onChange([...field.value, id]);
            }
          }

          return (
            <div className="flex flex-wrap gap-2.5">
              {TRAVEL_INTEREST_OPTIONS.map((option) => {
                const Icon = INTEREST_ICONS[option.id] ?? Zap;
                const isSelected = selectedSet.has(option.id);
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={isSelected}
                    disabled={disabled}
                    onClick={() => toggleInterest(option.id)}
                    className={cn(
                      'inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition-colors duration-150 motion-reduce:transition-none',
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
        }}
      />

      {errors.travelInterests?.message ? (
        <p role="alert" className="text-xs font-medium text-danger">
          {errors.travelInterests.message}
        </p>
      ) : null}
    </fieldset>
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
    <fieldset
      id={idPrefix && `${idPrefix}-preferredPace`}
      tabIndex={idPrefix ? -1 : undefined}
      className="space-y-3"
      disabled={disabled}
    >
      <legend className="text-sm font-medium text-text-primary">Ritmo preferido</legend>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Controller
          name="preferredPace"
          control={control}
          render={({ field }) =>
            field.value ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={disabled}
                onClick={() => field.onChange('')}
              >
                Limpar ritmo
              </Button>
            ) : (
              <span />
            )
          }
        />
      </div>

      <p className="text-xs text-text-secondary">
        Define a densidade padrão de atividades ao longo de cada dia de viagem.
      </p>

      <Controller
        name="preferredPace"
        control={control}
        render={({ field }) => (
          <div role="radiogroup" aria-label="Ritmo preferido" className="grid gap-3 sm:grid-cols-3">
            {TRAVEL_PACE_OPTIONS.map((option) => {
              const Icon = PACE_ICONS[option.value];
              const isSelected = field.value === option.value;
              return (
                <label
                  key={option.value}
                  className={cn(
                    'flex min-h-11 w-full cursor-pointer flex-col items-start gap-2 rounded-xl border p-4 text-left transition-colors duration-150 motion-reduce:transition-none',
                    RADIO_FOCUS_RING_CLASS,
                    isSelected
                      ? 'border-accent-solid bg-accent-soft text-text-primary'
                      : 'border-border-subtle bg-bg-elevated/60 text-text-primary hover:border-border-strong hover:bg-bg-elevated',
                  )}
                >
                  <input
                    type="radio"
                    className="sr-only"
                    name={field.name}
                    value={option.value}
                    checked={isSelected}
                    disabled={disabled}
                    onBlur={field.onBlur}
                    onChange={() => field.onChange(option.value)}
                  />
                  <span
                    aria-hidden="true"
                    className={cn(
                      'flex h-9 w-9 items-center justify-center rounded-lg',
                      isSelected
                        ? 'bg-accent-solid text-accent-foreground'
                        : 'bg-bg-surface text-text-secondary',
                    )}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="text-sm font-semibold text-text-primary">{option.label}</span>
                  <span className="text-xs leading-relaxed text-text-secondary">
                    {option.description}
                  </span>
                </label>
              );
            })}
          </div>
        )}
      />

      {errors.preferredPace?.message ? (
        <p role="alert" className="text-xs font-medium text-danger">
          {errors.preferredPace.message}
        </p>
      ) : null}
    </fieldset>
  );
}
