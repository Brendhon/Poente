import {
  Baby,
  ChevronDown,
  Coins,
  Compass,
  Flame,
  Gem,
  Heart,
  Landmark,
  Leaf,
  Mountain,
  Music,
  Palette,
  ShoppingBag,
  Sparkles,
  Sun,
  Trees,
  User,
  Users,
  UsersRound,
  Utensils,
  Wallet,
  Waves,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { useId, useState } from 'react';
import {
  Controller,
  useWatch,
  type Control,
  type FieldErrors,
  type UseFormRegister,
} from 'react-hook-form';
import { Badge, Field, Input, Textarea, cn } from '@/shared/ui';
import type { BudgetTier, GroupComposition, TripPace } from '../api/trips-api';
import {
  TRIP_GROUP_CONSTRAINTS_MAX,
  TRIP_TRAVELER_COUNT_MAX,
  TRIP_TRAVELER_COUNT_MIN,
  type TripFormValues,
} from '../model/trip-form-schema';
import {
  BUDGET_TIER_OPTIONS,
  countFilledTripProfileFields,
  GROUP_COMPOSITION_OPTIONS,
  TRIP_INTEREST_OPTIONS,
  TRIP_PACE_OPTIONS,
} from '../model/trip-profile-options';

const GROUP_ICONS: Record<GroupComposition, LucideIcon> = {
  solo: User,
  couple: Heart,
  family_with_kids: Baby,
  friends: Users,
  group: UsersRound,
};

const BUDGET_ICONS: Record<BudgetTier, LucideIcon> = {
  budget: Wallet,
  moderate: Coins,
  comfort: Sparkles,
  luxury: Gem,
};

const PACE_ICONS: Record<TripPace, LucideIcon> = {
  relaxed: Leaf,
  balanced: Sun,
  intense: Flame,
};

const INTEREST_ICONS: Record<string, LucideIcon> = {
  nature: Trees,
  gastronomy: Utensils,
  culture: Palette,
  history: Landmark,
  beaches: Waves,
  adventure: Mountain,
  shopping: ShoppingBag,
  family: Compass,
  wellness: Sparkles,
  nightlife: Music,
};

const FOCUS_RING_CLASS =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-text focus-visible:ring-offset-2 focus-visible:ring-offset-bg-canvas';

export interface TripProfileSectionProps {
  register: UseFormRegister<TripFormValues>;
  control: Control<TripFormValues>;
  errors: FieldErrors<TripFormValues>;
  idPrefix: string;
  defaultOpen: boolean;
  disabled?: boolean;
}

export function TripProfileSection({
  register,
  control,
  errors,
  idPrefix,
  defaultOpen,
  disabled = false,
}: TripProfileSectionProps) {
  const [userToggled, setUserToggled] = useState<boolean | null>(null);
  const titleId = useId();
  const panelId = useId();

  const [travelerCount, groupComposition, budgetTier, pace, tripInterests, groupConstraints] =
    useWatch({
      control,
      name: [
        'travelerCount',
        'groupComposition',
        'budgetTier',
        'pace',
        'tripInterests',
        'groupConstraints',
      ],
    });

  const rawCount = (travelerCount ?? '').trim();
  const parsedNumber = /^\d+$/.test(rawCount) ? Number(rawCount) : null;
  const parsedCount =
    parsedNumber !== null &&
    parsedNumber >= TRIP_TRAVELER_COUNT_MIN &&
    parsedNumber <= TRIP_TRAVELER_COUNT_MAX
      ? parsedNumber
      : null;
  const filledCount = countFilledTripProfileFields({
    travelerCount: parsedCount,
    groupComposition: groupComposition || null,
    budgetTier: budgetTier || null,
    pace: pace || null,
    tripInterests: tripInterests ?? [],
    groupConstraints: groupConstraints || null,
  });

  const hasProfileErrors = Boolean(
    errors.travelerCount ||
    errors.groupComposition ||
    errors.budgetTier ||
    errors.pace ||
    errors.tripInterests ||
    errors.groupConstraints,
  );
  const isOpen = hasProfileErrors || (userToggled ?? defaultOpen);
  const constraintsLength = (groupConstraints ?? '').length;

  return (
    <div className="rounded-xl border border-border-subtle bg-bg-elevated/35">
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={() => setUserToggled(!isOpen)}
        className={cn(
          'flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-4 py-3 text-left transition-colors duration-150 hover:bg-bg-elevated/60 motion-reduce:transition-none',
          FOCUS_RING_CLASS,
        )}
      >
        <span className="block min-w-0 flex-1 space-y-0.5">
          <span className="flex flex-wrap items-center gap-2">
            <span id={titleId} className="text-sm font-semibold text-text-primary">
              Perfil da viagem
            </span>
            {filledCount > 0 ? (
              <Badge variant="accent" size="sm">
                {filledCount === 1 ? '1 preenchido' : `${filledCount} preenchidos`}
              </Badge>
            ) : (
              <Badge variant="neutral" size="sm">
                Opcional
              </Badge>
            )}
          </span>
          <span className="block text-xs leading-relaxed text-text-secondary">
            Grupo, orçamento, ritmo e restrições para personalizar o roteiro e as sugestões do
            Atlas.
          </span>
        </span>

        <ChevronDown
          className={cn(
            'h-4 w-4 shrink-0 text-text-secondary transition-transform duration-150 motion-reduce:transition-none',
            isOpen ? 'rotate-180' : 'rotate-0',
          )}
          aria-hidden="true"
        />
      </button>

      {isOpen ? (
        <div
          id={panelId}
          role="region"
          aria-labelledby={titleId}
          className="space-y-6 border-t border-border-subtle px-4 py-5"
        >
          <Field
            label="Quantidade de viajantes (opcional)"
            htmlFor={`${idPrefix}-travelerCount`}
            hint={`Informe entre ${TRIP_TRAVELER_COUNT_MIN} e ${TRIP_TRAVELER_COUNT_MAX} pessoas.`}
            error={errors.travelerCount?.message}
            className="max-w-xs"
          >
            <Input
              type="text"
              inputMode="numeric"
              placeholder="Ex.: 2"
              disabled={disabled}
              {...register('travelerCount')}
            />
          </Field>

          <fieldset
            id={`${idPrefix}-groupComposition`}
            tabIndex={-1}
            aria-invalid={Boolean(errors.groupComposition) || undefined}
            className="space-y-2.5"
            disabled={disabled}
          >
            <legend className="text-sm font-medium text-text-primary">
              Composição do grupo (opcional)
            </legend>
            <Controller
              name="groupComposition"
              control={control}
              render={({ field }) => (
                <div className="flex flex-wrap gap-2">
                  {GROUP_COMPOSITION_OPTIONS.map((option) => {
                    const Icon = GROUP_ICONS[option.value];
                    const isSelected = field.value === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        aria-pressed={isSelected}
                        disabled={disabled}
                        onClick={() => field.onChange(isSelected ? '' : option.value)}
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
              )}
            />
          </fieldset>

          <fieldset
            id={`${idPrefix}-budgetTier`}
            tabIndex={-1}
            aria-invalid={Boolean(errors.budgetTier) || undefined}
            className="space-y-2.5"
            disabled={disabled}
          >
            <legend className="text-sm font-medium text-text-primary">
              Faixa de orçamento (opcional)
            </legend>
            <Controller
              name="budgetTier"
              control={control}
              render={({ field }) => (
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {BUDGET_TIER_OPTIONS.map((option) => {
                    const Icon = BUDGET_ICONS[option.value];
                    const isSelected = field.value === option.value;
                    return (
                      <OptionCardButton
                        key={option.value}
                        icon={Icon}
                        label={option.label}
                        description={option.description}
                        isSelected={isSelected}
                        disabled={disabled}
                        onClick={() => field.onChange(isSelected ? '' : option.value)}
                      />
                    );
                  })}
                </div>
              )}
            />
          </fieldset>

          <fieldset
            id={`${idPrefix}-pace`}
            tabIndex={-1}
            aria-invalid={Boolean(errors.pace) || undefined}
            className="space-y-2.5"
            disabled={disabled}
          >
            <legend className="text-sm font-medium text-text-primary">
              Ritmo da viagem (opcional)
            </legend>
            <p className="text-xs text-text-secondary">
              Sobrescreve o ritmo padrão do seu perfil apenas nesta viagem.
            </p>
            <Controller
              name="pace"
              control={control}
              render={({ field }) => (
                <div className="grid gap-2.5 sm:grid-cols-3">
                  {TRIP_PACE_OPTIONS.map((option) => {
                    const Icon = PACE_ICONS[option.value];
                    const isSelected = field.value === option.value;
                    return (
                      <OptionCardButton
                        key={option.value}
                        icon={Icon}
                        label={option.label}
                        description={option.description}
                        isSelected={isSelected}
                        disabled={disabled}
                        onClick={() => field.onChange(isSelected ? '' : option.value)}
                      />
                    );
                  })}
                </div>
              )}
            />
          </fieldset>

          <fieldset
            id={`${idPrefix}-tripInterests`}
            tabIndex={-1}
            aria-invalid={Boolean(errors.tripInterests) || undefined}
            className="space-y-2.5"
            disabled={disabled}
          >
            <legend className="text-sm font-medium text-text-primary">
              Interesses específicos da viagem (opcional)
            </legend>
            <Controller
              name="tripInterests"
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
                  <div className="flex flex-wrap gap-2">
                    {TRIP_INTEREST_OPTIONS.map((option) => {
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
            {errors.tripInterests?.message ? (
              <p role="alert" className="text-xs font-medium text-danger">
                {errors.tripInterests.message}
              </p>
            ) : null}
          </fieldset>

          <Field
            label="Restrições ou acessibilidade do grupo (opcional)"
            htmlFor={`${idPrefix}-groupConstraints`}
            hint={`Informe detalhes como mobilidade reduzida, alergias ou horários (${constraintsLength}/${TRIP_GROUP_CONSTRAINTS_MAX}).`}
            error={errors.groupConstraints?.message}
          >
            <Textarea
              rows={3}
              maxLength={TRIP_GROUP_CONSTRAINTS_MAX}
              placeholder="Ex.: Evitar escadas longas e incluir opções sem glúten."
              disabled={disabled}
              {...register('groupConstraints')}
            />
          </Field>
        </div>
      ) : null}
    </div>
  );
}

interface OptionCardButtonProps {
  icon: LucideIcon;
  label: string;
  description: string;
  isSelected: boolean;
  disabled: boolean;
  onClick: () => void;
}

function OptionCardButton({
  icon: Icon,
  label,
  description,
  isSelected,
  disabled,
  onClick,
}: OptionCardButtonProps) {
  return (
    <button
      type="button"
      aria-pressed={isSelected}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'flex min-h-11 w-full cursor-pointer flex-col items-start gap-2 rounded-xl border p-3.5 text-left transition-colors duration-150 motion-reduce:transition-none',
        FOCUS_RING_CLASS,
        isSelected
          ? 'border-accent-solid bg-accent-soft text-text-primary'
          : 'border-border-subtle bg-bg-elevated/60 text-text-primary hover:border-border-strong hover:bg-bg-elevated',
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'flex h-8 w-8 items-center justify-center rounded-lg',
          isSelected
            ? 'bg-accent-solid text-accent-foreground'
            : 'bg-bg-surface text-text-secondary',
        )}
      >
        <Icon className="h-4 w-4" aria-hidden="true" />
      </span>
      <span className="text-sm font-semibold text-text-primary">{label}</span>
      <span className="text-xs leading-relaxed text-text-secondary">{description}</span>
    </button>
  );
}
