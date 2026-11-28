import { zodResolver } from '@hookform/resolvers/zod';
import { useId, useMemo, useRef, useState, type FormEvent, type RefObject } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import {
  Button,
  Field,
  FormDisclosure,
  FormValidationSummary,
  Input,
  Textarea,
  UnsavedChangesDialog,
} from '@/shared/ui';
import type { TripDto, TripMutationPayload } from '../api/trips-api';
import { useUnsavedChangesGuard } from '@/shared/hooks/useUnsavedChangesGuard';
import { getCountryOptions } from '../model/countries';
import {
  mergeDestinations,
  parseDestinationInput,
  toTripFormValues,
  toTripMutationPayload,
  tripFormSchema,
  type TripFormValues,
} from '../model/trip-form-schema';
import { hasTripProfileData } from '../model/trip-profile-options';
import { CountryCombobox } from './CountryCombobox';
import { DestinationsField } from './DestinationsField';
import { TripProfileSection } from './TripProfileSection';

export interface TripFormSubmitHelpers {
  allowNextNavigation: () => void;
  resetWithValues: (values: TripFormValues) => void;
}

export interface TripFormProps {
  mode: 'create' | 'edit';
  initialTrip?: TripDto;
  isSubmitting: boolean;
  submitError?: string | null;
  submitSuccessMessage?: string | null;
  onSubmit: (payload: TripMutationPayload, helpers: TripFormSubmitHelpers) => Promise<void>;
  onCancel: () => void;
  externalBypassRef?: RefObject<boolean>;
}

const DETAILS_FIELDS = ['destinations', 'description'] as const;

const PROFILE_FIELDS = [
  'travelerCount',
  'groupComposition',
  'budgetTier',
  'pace',
  'tripInterests',
  'groupConstraints',
] as const;

export function TripForm({
  mode,
  initialTrip,
  isSubmitting,
  submitError,
  submitSuccessMessage,
  onSubmit,
  onCancel,
  externalBypassRef,
}: TripFormProps) {
  const idPrefix = useId();
  const [destinationDraft, setDestinationDraft] = useState('');
  const [countryQuery, setCountryQuery] = useState<string | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(
    mode === 'edit' && Boolean(initialTrip?.destinations.length || initialTrip?.description),
  );
  const [profileOpen, setProfileOpen] = useState(
    mode === 'edit' && hasTripProfileData(initialTrip?.profile),
  );
  const [invalidAttempt, setInvalidAttempt] = useState(0);
  const endDateIsAutomatic = useRef(!initialTrip || initialTrip.startDate === initialTrip.endDate);

  const {
    register,
    control,
    handleSubmit,
    setValue,
    getValues,
    reset,
    trigger,
    clearErrors,
    formState,
  } = useForm<TripFormValues>({
    resolver: zodResolver(tripFormSchema),
    defaultValues: toTripFormValues(initialTrip),
    shouldFocusError: false,
  });

  // Read isDirty during render so React Hook Form's Proxy starts tracking dirty state immediately.
  const { errors, isDirty } = formState;
  const [destinations, startDate] = useWatch({ control, name: ['destinations', 'startDate'] });
  const hasUnsavedChanges =
    isDirty || Boolean(countryQuery?.trim()) || destinationDraft.trim().length > 0;

  const guard = useUnsavedChangesGuard({
    isDirty: hasUnsavedChanges,
    externalBypassRef,
  });

  const countryOptions = useMemo(
    () => getCountryOptions(initialTrip?.country),
    [initialTrip?.country],
  );

  function resetWithValues(values: TripFormValues) {
    setDestinationDraft('');
    setCountryQuery(null);
    endDateIsAutomatic.current &&= values.startDate === values.endDate;
    reset(values);
  }

  async function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const pending = parseDestinationInput(destinationDraft);
    if (pending.length > 0) {
      const merged = mergeDestinations(getValues('destinations'), pending);
      setValue('destinations', merged, { shouldDirty: true, shouldValidate: true });
      setDestinationDraft('');
    }

    await handleSubmit(
      async (values) => {
        if (isSubmitting) return;
        const payload = toTripMutationPayload(values, initialTrip?.country);
        await onSubmit(payload, {
          allowNextNavigation: guard.allowNextNavigation,
          resetWithValues,
        });
      },
      (invalidFields) => {
        if (DETAILS_FIELDS.some((name) => invalidFields[name])) setDetailsOpen(true);
        if (PROFILE_FIELDS.some((name) => invalidFields[name])) setProfileOpen(true);
        setInvalidAttempt((count) => count + 1);
      },
    )(event);
  }

  const destinationsError =
    errors.destinations?.message ??
    errors.destinations?.find?.((item) => Boolean(item?.message))?.message;

  const issues = (
    ['name', 'countryCode', 'startDate', 'endDate', ...DETAILS_FIELDS, ...PROFILE_FIELDS] as const
  ).flatMap((name) => {
    const message =
      name === 'destinations'
        ? destinationsError
        : name === 'tripInterests'
          ? (errors.tripInterests?.message ??
            errors.tripInterests?.find?.((item) => Boolean(item?.message))?.message)
          : errors[name]?.message;
    return message ? [{ id: `${idPrefix}-${name}`, message }] : [];
  });

  return (
    <>
      <form noValidate onSubmit={handleFormSubmit} className="space-y-5">
        {submitError ? (
          <div
            role="alert"
            className="rounded-lg border border-danger/40 bg-danger-soft px-4 py-3 text-sm text-danger"
          >
            {submitError}
          </div>
        ) : null}

        {submitSuccessMessage ? (
          <div
            role="status"
            className="rounded-lg border border-success/40 bg-success-soft px-4 py-3 text-sm text-success"
          >
            {submitSuccessMessage}
          </div>
        ) : null}

        <FormValidationSummary
          attempt={invalidAttempt}
          issues={issues}
          onRevealIssue={(id) => {
            if (DETAILS_FIELDS.some((name) => id === `${idPrefix}-${name}`)) setDetailsOpen(true);
            if (PROFILE_FIELDS.some((name) => id === `${idPrefix}-${name}`)) setProfileOpen(true);
          }}
        />

        <div className="grid items-start gap-5 lg:grid-cols-2 lg:gap-8">
          <div className="min-w-0 space-y-5">
            <Field
              label="Nome da viagem"
              htmlFor={`${idPrefix}-name`}
              required
              error={errors.name?.message}
            >
              <Input
                type="text"
                autoFocus={mode === 'create'}
                disabled={isSubmitting}
                placeholder="Ex.: Férias em Portugal"
                {...register('name')}
              />
            </Field>

            <Field
              label="País principal"
              htmlFor={`${idPrefix}-countryCode`}
              required
              error={errors.countryCode?.message}
            >
              <Controller
                name="countryCode"
                control={control}
                render={({ field }) => (
                  <CountryCombobox
                    options={countryOptions}
                    countryCode={field.value}
                    query={countryQuery}
                    onQueryChange={(query) => {
                      setCountryQuery(query);
                      if (field.value) field.onChange('');
                    }}
                    onSelect={(code) => {
                      setCountryQuery(null);
                      field.onChange(code);
                      clearErrors('countryCode');
                    }}
                    onBlur={() => {
                      field.onBlur();
                      if (countryQuery?.trim()) void trigger('countryCode');
                    }}
                    inputRef={field.ref}
                    disabled={isSubmitting}
                  />
                )}
              />
            </Field>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field
                label="Data de início"
                htmlFor={`${idPrefix}-startDate`}
                required
                error={errors.startDate?.message}
              >
                <Input
                  type="date"
                  disabled={isSubmitting}
                  {...register('startDate', {
                    onChange: (event) => {
                      if (endDateIsAutomatic.current) {
                        setValue('endDate', String(event.target.value), { shouldDirty: true });
                      }
                      void trigger(['startDate', 'endDate']);
                    },
                  })}
                />
              </Field>

              <Field
                label="Data de término"
                htmlFor={`${idPrefix}-endDate`}
                required
                error={errors.endDate?.message}
              >
                <Input
                  type="date"
                  min={startDate || undefined}
                  disabled={isSubmitting}
                  {...register('endDate', {
                    onChange: () => {
                      endDateIsAutomatic.current = false;
                      void trigger('endDate');
                    },
                  })}
                />
              </Field>
            </div>
          </div>
          <div className="min-w-0 space-y-5">
            <FormDisclosure
              label="Sobre a viagem"
              description="Destinos e descrição."
              open={detailsOpen}
              onToggle={() => setDetailsOpen(!detailsOpen)}
              disabled={isSubmitting}
            >
              <DestinationsField
                id={`${idPrefix}-destinations`}
                value={destinations}
                draft={destinationDraft}
                onDraftChange={setDestinationDraft}
                onChange={(nextDestinations) =>
                  setValue('destinations', nextDestinations, {
                    shouldDirty: true,
                    shouldValidate: true,
                  })
                }
                error={destinationsError}
                disabled={isSubmitting}
              />

              <Field
                label="Descrição (opcional)"
                htmlFor={`${idPrefix}-description`}
                hint="Se preenchida, informe entre 10 e 1000 caracteres."
                error={errors.description?.message}
              >
                <Textarea
                  rows={3}
                  disabled={isSubmitting}
                  placeholder="Ex.: Roteiro entre Lisboa e Porto com foco em gastronomia e caminhadas."
                  {...register('description')}
                />
              </Field>
            </FormDisclosure>

            <FormDisclosure
              label="Perfil da viagem"
              description="Grupo, orçamento, ritmo, interesses e restrições."
              open={profileOpen}
              onToggle={() => setProfileOpen(!profileOpen)}
              keepMounted={false}
              disabled={isSubmitting}
            >
              <TripProfileSection
                register={register}
                control={control}
                errors={errors}
                idPrefix={idPrefix}
                disabled={isSubmitting}
              />
            </FormDisclosure>
          </div>
        </div>
        <div className="flex flex-col gap-3 border-t border-border-subtle pt-5 sm:flex-row sm:justify-end">
          <Button type="submit" variant="primary" isLoading={isSubmitting}>
            {mode === 'create' ? 'Criar viagem' : 'Salvar alterações'}
          </Button>
          <Button type="button" variant="secondary" disabled={isSubmitting} onClick={onCancel}>
            Cancelar
          </Button>
        </div>
      </form>

      <UnsavedChangesDialog guard={guard} />
    </>
  );
}
