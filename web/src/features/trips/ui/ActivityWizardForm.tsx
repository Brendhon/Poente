import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, ArrowRight, Check, MapPin, X } from 'lucide-react';
import { useMemo, useState, type FormEvent, type RefObject } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Badge, Button, ConfirmDialog, Field, Input, Select, Textarea, cn } from '@/shared/ui';
import type {
  ActivityDto,
  ActivityMutationPayload,
  ActivityPlaceDto,
  ActivityType,
} from '../api/activities-api';
import type { TripDto } from '../api/trips-api';
import { useUnsavedChangesGuard } from '@/shared/hooks/useUnsavedChangesGuard';
import {
  ACTIVITY_CATEGORIES,
  getCategoryMeta,
  getSubTypeLabel,
  isValidActivitySubType,
} from '../model/activity-categories';
import {
  createActivityFormSchema,
  toActivityFormValues,
  toActivityMutationPayload,
  type ActivityFormValues,
} from '../model/activity-form-schema';
import { formatTripDateRange } from '../model/trip-dates';
import { ActivityCategoryIcon } from './ActivityCategoryIcon';
import { PlaceSearchStep } from './PlaceSearchStep';

export type WizardStep = 1 | 2 | 3;

export interface ActivityWizardSubmitHelpers {
  allowNextNavigation: () => void;
}

export interface ActivityWizardFormProps {
  mode: 'create' | 'edit';
  trip: TripDto;
  initialActivity?: ActivityDto;
  prefillDate?: string | null;
  isSubmitting: boolean;
  submitError?: string | null;
  onSubmit: (
    payload: ActivityMutationPayload,
    helpers: ActivityWizardSubmitHelpers,
  ) => Promise<void>;
  onCancel: () => void;
  externalBypassRef?: RefObject<boolean>;
}

const STEP_ITEMS: ReadonlyArray<{ step: WizardStep; title: string }> = [
  { step: 1, title: 'Categoria' },
  { step: 2, title: 'Local (opcional)' },
  { step: 3, title: 'Detalhes e horário' },
];

export function ActivityWizardForm({
  mode,
  trip,
  initialActivity,
  prefillDate,
  isSubmitting,
  submitError,
  onSubmit,
  onCancel,
  externalBypassRef,
}: ActivityWizardFormProps) {
  const [currentStep, setCurrentStep] = useState<WizardStep>(mode === 'edit' ? 3 : 1);

  const schema = useMemo(
    () => createActivityFormSchema({ startDate: trip.startDate, endDate: trip.endDate }),
    [trip.startDate, trip.endDate],
  );

  const defaultValues = useMemo(
    () =>
      toActivityFormValues({
        activity: initialActivity,
        tripStartDate: trip.startDate,
        tripEndDate: trip.endDate,
        prefillDate,
      }),
    [initialActivity, trip.startDate, trip.endDate, prefillDate],
  );

  const { register, control, handleSubmit, setValue, getValues, formState } =
    useForm<ActivityFormValues>({
      resolver: zodResolver(schema),
      defaultValues,
    });

  // Read isDirty during render so React Hook Form's Proxy tracks dirty state from the first edit.
  const { errors, isDirty } = formState;
  const selectedType = useWatch({ control, name: 'type' });
  const selectedSubType = useWatch({ control, name: 'subType' });
  const selectedPlace = useWatch({ control, name: 'place' });
  const startDateValue = useWatch({ control, name: 'startDate' });
  const endDateValue = useWatch({ control, name: 'endDate' });
  const startTimeValue = useWatch({ control, name: 'startTime' });
  const endTimeValue = useWatch({ control, name: 'endTime' });

  const { isPromptOpen, confirmLeave, cancelLeave, allowNextNavigation } = useUnsavedChangesGuard({
    isDirty,
    externalBypassRef,
  });

  const activeCategory = getCategoryMeta(selectedType);
  const activeSubTypeLabel = getSubTypeLabel(selectedType, selectedSubType);
  const tripRangeLabel = formatTripDateRange(trip.startDate, trip.endDate);

  function handleSelectType(nextType: ActivityType) {
    setValue('type', nextType, { shouldDirty: true, shouldValidate: true });
    const currentSubType = getValues('subType');
    if (currentSubType && !isValidActivitySubType(nextType, currentSubType)) {
      setValue('subType', '', { shouldDirty: true, shouldValidate: true });
    }
  }

  function handleSelectPlace(place: ActivityPlaceDto) {
    const previousPlace = getValues('place');
    const currentTitle = getValues('title').trim();
    setValue('place', place, { shouldDirty: true });

    if (!currentTitle || (previousPlace && currentTitle === previousPlace.displayName)) {
      setValue('title', place.displayName, { shouldDirty: true, shouldValidate: true });
    }

    const currentType = getValues('type');
    const currentSubType = getValues('subType').trim();
    if (
      !currentSubType &&
      place.primaryType &&
      isValidActivitySubType(currentType, place.primaryType)
    ) {
      setValue('subType', place.primaryType, { shouldDirty: true, shouldValidate: true });
    }
  }

  function handleClearPlace() {
    setValue('place', null, { shouldDirty: true });
  }

  function handleAdvanceFromStep2(draftQuery: string) {
    const currentTitle = getValues('title').trim();
    if (!currentTitle && draftQuery.trim()) {
      setValue('title', draftQuery.trim(), { shouldDirty: true });
    }
    setCurrentStep(3);
  }

  async function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await handleSubmit(async (values) => {
      const payload = toActivityMutationPayload(values);
      await onSubmit(payload, { allowNextNavigation });
    })(event);
  }

  return (
    <>
      <div className="space-y-6">
        <nav aria-label="Etapas do cadastro de atividade">
          <ol className="grid grid-cols-3 gap-2">
            {STEP_ITEMS.map((item) => {
              const isActive = currentStep === item.step;
              const isCompleted = currentStep > item.step;

              return (
                <li key={item.step}>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    aria-current={isActive ? 'step' : undefined}
                    onClick={() => setCurrentStep(item.step)}
                    className={cn(
                      'flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-medium',
                      'transition-colors duration-150 motion-reduce:transition-none',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-text focus-visible:ring-offset-2 focus-visible:ring-offset-bg-surface',
                      isActive
                        ? 'border-accent-text/60 bg-accent-soft text-text-primary'
                        : isCompleted
                          ? 'border-border-strong bg-bg-elevated/70 text-text-primary hover:border-accent-text/40'
                          : 'border-border-subtle bg-bg-elevated/30 text-text-secondary hover:border-border-strong hover:text-text-primary',
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        'flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold',
                        isActive
                          ? 'bg-accent-solid text-accent-foreground'
                          : isCompleted
                            ? 'bg-success-soft text-success'
                            : 'bg-bg-elevated text-text-secondary',
                      )}
                    >
                      {isCompleted ? <Check className="h-3 w-3" /> : item.step}
                    </span>
                    <span className="truncate">{item.title}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>

        {currentStep === 1 ? (
          <div className="space-y-5">
            <div className="space-y-1">
              <h2 className="font-display text-lg font-semibold text-text-primary">
                Qual é o tipo de atividade?
              </h2>
              <p className="text-sm leading-relaxed text-text-secondary">
                Escolha a categoria principal para organizar o roteiro e refinar a busca de locais.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {ACTIVITY_CATEGORIES.map((category) => {
                const isSelected = selectedType === category.value;
                return (
                  <button
                    key={category.value}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => handleSelectType(category.value)}
                    className={cn(
                      'flex min-h-11 cursor-pointer flex-col gap-2 rounded-xl border p-4 text-left',
                      'transition-colors duration-150 motion-reduce:transition-none',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-text focus-visible:ring-offset-2 focus-visible:ring-offset-bg-surface',
                      isSelected
                        ? 'border-accent-text bg-accent-soft/50'
                        : 'border-border-subtle bg-bg-elevated/50 hover:border-border-strong hover:bg-bg-elevated',
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant={category.badgeVariant} size="sm">
                        <ActivityCategoryIcon
                          type={category.value}
                          className="h-3.5 w-3.5 shrink-0"
                        />
                        <span>{category.label}</span>
                      </Badge>
                      {isSelected ? (
                        <Check className="h-4 w-4 shrink-0 text-accent-text" aria-hidden="true" />
                      ) : null}
                    </div>
                    <p className="text-xs leading-relaxed text-text-secondary">
                      {category.description}
                    </p>
                  </button>
                );
              })}
            </div>

            <Field
              label="Subtipo (opcional)"
              hint="Ajuda a especificar o local na busca e nos cartões do roteiro."
              error={errors.subType?.message}
            >
              <Select
                value={selectedSubType}
                onChange={(event) =>
                  setValue('subType', event.target.value, {
                    shouldDirty: true,
                    shouldValidate: true,
                  })
                }
              >
                <option value="">Sem subtipo específico</option>
                {activeCategory.subTypes.map((subType) => (
                  <option key={subType.value} value={subType.value}>
                    {subType.label}
                  </option>
                ))}
              </Select>
            </Field>

            <div className="flex flex-col-reverse gap-3 border-t border-border-subtle pt-5 sm:flex-row sm:justify-between">
              <Button type="button" variant="secondary" onClick={onCancel}>
                Cancelar
              </Button>
              <Button
                type="button"
                variant="primary"
                rightIcon={<ArrowRight className="h-4 w-4" aria-hidden="true" />}
                onClick={() => setCurrentStep(2)}
              >
                Continuar para local
              </Button>
            </div>
          </div>
        ) : null}

        {currentStep === 2 ? (
          <PlaceSearchStep
            activityType={selectedType}
            subType={selectedSubType}
            selectedPlace={selectedPlace}
            tripCountryName={trip.country.name}
            onSelectPlace={handleSelectPlace}
            onClearPlace={handleClearPlace}
            onNext={handleAdvanceFromStep2}
            onSkipManual={handleAdvanceFromStep2}
            onBack={() => setCurrentStep(1)}
          />
        ) : null}

        {currentStep === 3 ? (
          <form noValidate onSubmit={handleFormSubmit} className="space-y-5">
            {submitError || errors.subType?.message ? (
              <div
                role="alert"
                className="rounded-lg border border-danger/40 bg-danger-soft px-4 py-3 text-sm text-danger"
              >
                {submitError ?? errors.subType?.message}
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-subtle bg-bg-elevated/45 px-4 py-3">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <Badge variant={activeCategory.badgeVariant} size="sm">
                  <ActivityCategoryIcon type={selectedType} className="h-3 w-3 shrink-0" />
                  <span>{activeSubTypeLabel ?? activeCategory.label}</span>
                </Badge>

                {selectedPlace ? (
                  <span className="inline-flex min-w-0 items-center gap-1 text-xs text-text-secondary">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-accent-text" aria-hidden="true" />
                    <span className="truncate">{selectedPlace.displayName}</span>
                  </span>
                ) : (
                  <span className="text-xs text-text-secondary">Sem local vinculado</span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isSubmitting}
                  onClick={() => setCurrentStep(1)}
                >
                  Categoria
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isSubmitting}
                  onClick={() => setCurrentStep(2)}
                >
                  {selectedPlace ? 'Trocar local' : 'Buscar local'}
                </Button>
              </div>
            </div>

            <Field label="Título da atividade" required error={errors.title?.message}>
              <Input
                type="text"
                autoFocus={mode === 'create'}
                disabled={isSubmitting}
                placeholder="Ex.: Check-in no hotel, Museu do Prado, Voo de ida..."
                {...register('title')}
              />
            </Field>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field
                label="Data de início"
                required
                hint={`Período da viagem: ${tripRangeLabel}`}
                error={errors.startDate?.message}
              >
                <Input
                  type="date"
                  min={trip.startDate}
                  max={trip.endDate}
                  disabled={isSubmitting}
                  {...register('startDate', {
                    onChange: (event) => {
                      const nextStart = String(event.target.value ?? '');
                      if (nextStart && endDateValue && endDateValue < nextStart) {
                        setValue('endDate', nextStart, {
                          shouldDirty: true,
                          shouldValidate: true,
                        });
                      }
                    },
                  })}
                />
              </Field>

              <Field label="Data de término" required error={errors.endDate?.message}>
                <Input
                  type="date"
                  min={startDateValue || trip.startDate}
                  max={trip.endDate}
                  disabled={isSubmitting}
                  {...register('endDate')}
                />
              </Field>
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-text-secondary">
                  Horários opcionais — deixe em branco para atividade sem horário fixo
                </span>
                {startTimeValue || endTimeValue ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={isSubmitting}
                    leftIcon={<X className="h-3.5 w-3.5" aria-hidden="true" />}
                    onClick={() => {
                      setValue('startTime', '', { shouldDirty: true, shouldValidate: true });
                      setValue('endTime', '', { shouldDirty: true, shouldValidate: true });
                    }}
                  >
                    Limpar horários
                  </Button>
                ) : null}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Horário de início (opcional)" error={errors.startTime?.message}>
                  <Input type="time" disabled={isSubmitting} {...register('startTime')} />
                </Field>

                <Field label="Horário de término (opcional)" error={errors.endTime?.message}>
                  <Input type="time" disabled={isSubmitting} {...register('endTime')} />
                </Field>
              </div>
            </div>

            <Field
              label="Notas (opcional)"
              hint="Reservas, códigos de ingresso, lembretes ou observações (até 2000 caracteres)."
              error={errors.notes?.message}
            >
              <Textarea
                rows={4}
                disabled={isSubmitting}
                placeholder="Ex.: Comprar ingressos antecipados ou confirmar horário do check-in."
                {...register('notes')}
              />
            </Field>

            <div className="flex flex-col-reverse gap-3 border-t border-border-subtle pt-5 sm:flex-row sm:justify-between">
              <Button
                type="button"
                variant="secondary"
                disabled={isSubmitting}
                leftIcon={<ArrowLeft className="h-4 w-4" aria-hidden="true" />}
                onClick={() => setCurrentStep(2)}
              >
                Voltar ao local
              </Button>

              <div className="flex flex-col-reverse gap-2 sm:flex-row">
                <Button type="button" variant="ghost" disabled={isSubmitting} onClick={onCancel}>
                  Cancelar
                </Button>
                <Button type="submit" variant="primary" isLoading={isSubmitting}>
                  {mode === 'create' ? 'Adicionar ao roteiro' : 'Salvar alterações'}
                </Button>
              </div>
            </div>
          </form>
        ) : null}
      </div>

      <ConfirmDialog
        open={isPromptOpen}
        onOpenChange={(open) => {
          if (!open) {
            cancelLeave();
          }
        }}
        title="Descartar alterações não salvas?"
        description="Você tem alterações pendentes nesta atividade. Se sair agora, o que foi modificado será perdido."
        confirmLabel="Sair sem salvar"
        cancelLabel="Continuar editando"
        variant="danger"
        onConfirm={confirmLeave}
      />
    </>
  );
}
