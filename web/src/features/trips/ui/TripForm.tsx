import { zodResolver } from '@hookform/resolvers/zod';
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import {
  Button,
  buttonVariants,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  FormActions,
  Field,
  FormDisclosure,
  FormValidationSummary,
  Input,
  Textarea,
  UnsavedChangesDialog,
} from '@/shared/ui';
import { Link, useLocation } from 'react-router-dom';
import { ROUTES } from '@/shared/routes/routes';
import type { CreateTripPayload, TripDto } from '../api/trips-api';
import { useUnsavedChangesGuard } from '@/shared/hooks/useUnsavedChangesGuard';
import { getIntlLocale, useActiveLocale } from '@/shared/i18n';
import { useCreateTripRoster } from '../hooks/useCreateTripRoster';
import { getCountryOptions } from '../model/countries';
import {
  mergeDestinations,
  parseDestinationInput,
  toManualTravelerCountValue,
  toTripFormPayload,
  toTripFormValues,
  tripFormSchema,
  TRIP_TRAVELER_COUNT_MAX,
  type TripFormValues,
} from '../model/trip-form-schema';
import { hasTripProfileData } from '../model/trip-profile-options';
import { CountryCombobox } from './CountryCombobox';
import { DestinationsField } from './DestinationsField';
import { DraftTravelerRoster } from './DraftTravelerRoster';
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
  onSubmit: (payload: CreateTripPayload, helpers: TripFormSubmitHelpers) => Promise<void>;
  onCancel: () => void;
  focusTravelerCount?: boolean;
  externalBypassRef?: RefObject<boolean>;
  /** Shows one section card at a time instead of the two-column layout with disclosures. */
  section?: TripFormSection;
  onSectionChange?: (section: TripFormSection) => void;
  onFormEdit?: () => void;
}

export const TRIP_FORM_SECTIONS = [
  { value: 'basics', label: 'Dados da viagem' },
  { value: 'travelers', label: 'Viajantes' },
  { value: 'details', label: 'Sobre a viagem' },
  { value: 'profile', label: 'Perfil da viagem' },
] as const;

export type TripFormSection = (typeof TRIP_FORM_SECTIONS)[number]['value'];

const currencies = Intl.supportedValuesOf('currency');

const DETAILS_FIELDS = ['destinations', 'description'] as const;

const PROFILE_FIELDS = [
  'groupComposition',
  'budgetTier',
  'pace',
  'tripInterests',
  'groupConstraints',
] as const;

const BASIC_FIELDS = ['name', 'countryCode', 'defaultCurrency', 'startDate', 'endDate'] as const;

const ISSUE_FIELDS = [
  ...BASIC_FIELDS,
  'travelerCount',
  ...DETAILS_FIELDS,
  ...PROFILE_FIELDS,
] as const;

function sectionOfField(name: string): TripFormSection {
  if (name === 'travelerCount') return 'travelers';
  if ((DETAILS_FIELDS as readonly string[]).includes(name)) return 'details';
  if ((PROFILE_FIELDS as readonly string[]).includes(name)) return 'profile';
  return 'basics';
}

export function TripForm({
  mode,
  initialTrip,
  isSubmitting: submitPending,
  submitError,
  submitSuccessMessage,
  onSubmit,
  onCancel,
  focusTravelerCount = false,
  externalBypassRef,
  section,
  onSectionChange,
  onFormEdit,
}: TripFormProps) {
  const idPrefix = useId();
  const { search } = useLocation();
  const [destinationDraft, setDestinationDraft] = useState('');
  const [countryQuery, setCountryQuery] = useState<string | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(
    mode === 'edit' && Boolean(initialTrip?.destinations.length || initialTrip?.description),
  );
  const [profileOpen, setProfileOpen] = useState(
    mode === 'edit' && hasTripProfileData(initialTrip?.profile),
  );
  const [travelersOpen, setTravelersOpen] = useState(focusTravelerCount);
  const [shiftActivities, setShiftActivities] = useState(false);
  const [invalidAttempt, setInvalidAttempt] = useState(0);
  const endDateIsAutomatic = useRef(!initialTrip || initialTrip.startDate === initialTrip.endDate);

  const {
    register,
    control,
    handleSubmit,
    setValue,
    setError,
    getValues,
    reset,
    resetField,
    setFocus,
    trigger,
    clearErrors,
    watch,
    formState,
  } = useForm<TripFormValues>({
    resolver: zodResolver(tripFormSchema),
    defaultValues: toTripFormValues(initialTrip),
    shouldFocusError: false,
  });

  useEffect(() => {
    if (!onFormEdit) return;
    const subscription = watch(() => {
      onFormEdit();
    });
    return () => subscription.unsubscribe();
  }, [onFormEdit, watch]);

  useEffect(() => {
    if (focusTravelerCount) setFocus('travelerCount');
  }, [focusTravelerCount, setFocus]);

  // Read isDirty during render so React Hook Form's Proxy starts tracking dirty state immediately.
  const { errors, isDirty, dirtyFields, isSubmitting: formSubmitting } = formState;
  const isSubmitting = submitPending || formSubmitting;
  const [destinations, startDate, travelerCount] = useWatch({
    control,
    name: ['destinations', 'startDate', 'travelerCount'],
  });
  const serverCount = toManualTravelerCountValue(initialTrip);
  const countIsDirty = Boolean(dirtyFields.travelerCount);
  useEffect(() => {
    if (mode === 'edit' && !countIsDirty) {
      resetField('travelerCount', { defaultValue: serverCount });
    }
  }, [countIsDirty, mode, resetField, serverCount]);
  const count = Number(mode === 'edit' && !countIsDirty ? serverCount : travelerCount);
  const unnamedCount = Number.isInteger(count) && count > 0 ? count : 0;
  const {
    roster,
    reviewNotice,
    travelerDraftDirty,
    setTravelerDraftDirty,
    saveTraveler,
    pickTravelers,
    removeTraveler,
    prepareRosterSubmission,
    recoverStaleReview,
  } = useCreateTripRoster({
    revealTravelers: () => reveal('travelers'),
    decrementManualCount: () =>
      setValue('travelerCount', unnamedCount > 1 ? String(unnamedCount - 1) : '', {
        shouldDirty: true,
        shouldValidate: true,
      }),
  });
  const namedCount = initialTrip?.profile.namedTravelerCount ?? roster.length;
  const total = namedCount + unnamedCount;
  const hasUnsavedChanges =
    isDirty ||
    roster.length > 0 ||
    travelerDraftDirty ||
    Boolean(countryQuery?.trim()) ||
    destinationDraft.trim().length > 0;

  const guard = useUnsavedChangesGuard({
    isDirty: hasUnsavedChanges,
    externalBypassRef,
  });

  const locale = useActiveLocale();
  const currencyNames = useMemo(
    () => new Intl.DisplayNames(getIntlLocale(locale), { type: 'currency' }),
    [locale],
  );
  const countryOptions = useMemo(
    () => getCountryOptions(initialTrip?.country, locale),
    [initialTrip?.country, locale],
  );

  const canShiftActivities =
    mode === 'edit' && Boolean(initialTrip && startDate && startDate !== initialTrip.startDate);

  function reveal(target: TripFormSection) {
    if (target === 'travelers') setTravelersOpen(true);
    if (target === 'details') setDetailsOpen(true);
    if (target === 'profile') setProfileOpen(true);
    if (section && target !== section) onSectionChange?.(target);
  }

  function resetWithValues(values: TripFormValues) {
    setDestinationDraft('');
    setCountryQuery(null);
    setShiftActivities(false);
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
        if (submitPending) return;
        if (
          (mode === 'create' || countIsDirty) &&
          namedCount + Number(values.travelerCount) > TRIP_TRAVELER_COUNT_MAX
        ) {
          setError('travelerCount', {
            message: `O grupo pode ter até ${TRIP_TRAVELER_COUNT_MAX} viajantes ao todo.`,
          });
          reveal('travelers');
          setInvalidAttempt((attempt) => attempt + 1);
          return;
        }
        if (!prepareRosterSubmission()) return;
        const basePayload = toTripFormPayload({
          values,
          country: initialTrip?.country,
          defaultCurrencyDirty: Boolean(dirtyFields.defaultCurrency),
          mode,
          countIsDirty,
          roster,
        });
        const payload =
          mode === 'edit' &&
          shiftActivities &&
          initialTrip &&
          values.startDate !== initialTrip.startDate
            ? { ...basePayload, shiftActivities: true }
            : basePayload;
        try {
          await onSubmit(payload, {
            allowNextNavigation: guard.allowNextNavigation,
            resetWithValues,
          });
        } catch (cause) {
          await recoverStaleReview(cause, payload);
        }
      },
      (invalidFields) => {
        if (invalidFields.travelerCount) setTravelersOpen(true);
        if (DETAILS_FIELDS.some((name) => invalidFields[name])) setDetailsOpen(true);
        if (PROFILE_FIELDS.some((name) => invalidFields[name])) setProfileOpen(true);
        const firstInvalid = ISSUE_FIELDS.find((name) => invalidFields[name]);
        if (firstInvalid) reveal(sectionOfField(firstInvalid));
        setInvalidAttempt((count) => count + 1);
      },
    )(event);
  }

  const destinationsError =
    errors.destinations?.message ??
    errors.destinations?.find?.((item) => Boolean(item?.message))?.message;

  const issues = ISSUE_FIELDS.flatMap((name) => {
    const message =
      name === 'destinations'
        ? destinationsError
        : name === 'tripInterests'
          ? (errors.tripInterests?.message ??
            errors.tripInterests?.find?.((item) => Boolean(item?.message))?.message)
          : errors[name]?.message;
    return message ? [{ id: `${idPrefix}-${name}`, message }] : [];
  });

  const sectionFields: Record<TripFormSection, ReactNode> = {
    basics: (
      <>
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
                  onFormEdit?.();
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

        {canShiftActivities ? (
          <div className="space-y-1 rounded-lg border border-border-subtle bg-bg-elevated/50 px-3.5 py-2.5">
            <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium text-text-primary sm:min-h-0">
              <input
                type="checkbox"
                checked={shiftActivities}
                disabled={isSubmitting}
                onChange={(event) => {
                  setShiftActivities(event.target.checked);
                  onFormEdit?.();
                }}
                className="size-4 shrink-0 rounded accent-accent-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text"
              />
              Deslocar as atividades do roteiro junto com a nova data de início
            </label>
            <p className="pl-7 text-xs text-text-secondary">
              Todas as atividades mantêm a ordem dos dias e os horários.
            </p>
          </div>
        ) : null}

        <Field
          label="Moeda do orçamento"
          htmlFor={`${idPrefix}-defaultCurrency`}
          hint={
            mode === 'edit'
              ? 'A moeda pode mudar enquanto não houver custos registrados nas atividades nem nos custos gerais.'
              : undefined
          }
          error={errors.defaultCurrency?.message}
        >
          <Input
            type="text"
            list={`${idPrefix}-currencies`}
            maxLength={3}
            autoCapitalize="characters"
            className="uppercase"
            disabled={isSubmitting}
            {...register('defaultCurrency')}
          />
          <datalist id={`${idPrefix}-currencies`}>
            {currencies.map((code) => (
              <option key={code} value={code} label={currencyNames.of(code)} />
            ))}
          </datalist>
        </Field>
      </>
    ),
    travelers: (
      <>
        <Field
          label="Viajantes sem nome (opcional)"
          htmlFor={`${idPrefix}-travelerCount`}
          hint="Conte só as pessoas que ainda não têm nome na lista."
          error={errors.travelerCount?.message}
          className="max-w-xs"
        >
          <Input
            type="text"
            inputMode="numeric"
            className="scroll-mt-24"
            placeholder="Ex.: 2"
            disabled={isSubmitting}
            {...register('travelerCount', { onBlur: () => void trigger('travelerCount') })}
          />
        </Field>
        {reviewNotice && (
          <p role="alert" className="text-sm text-warning">
            {reviewNotice}
          </p>
        )}
        {mode === 'create' ? (
          <DraftTravelerRoster
            travelers={roster}
            manualCount={unnamedCount}
            disabled={isSubmitting}
            onDraftChange={setTravelerDraftDirty}
            onSave={saveTraveler}
            onPick={pickTravelers}
            onRemove={removeTraveler}
          />
        ) : (
          initialTrip && (
            <Link
              to={{ pathname: ROUTES.tripTravelers(initialTrip.id), search }}
              className={buttonVariants({ variant: 'secondary' })}
            >
              Gerenciar lista de viajantes
            </Link>
          )
        )}
      </>
    ),
    details: (
      <>
        <DestinationsField
          id={`${idPrefix}-destinations`}
          value={destinations}
          draft={destinationDraft}
          onDraftChange={(nextDraft) => {
            setDestinationDraft(nextDraft);
            onFormEdit?.();
          }}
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
      </>
    ),
    profile: (
      <TripProfileSection
        register={register}
        control={control}
        errors={errors}
        idPrefix={idPrefix}
        disabled={isSubmitting}
      />
    ),
  };
  const sectionDescriptions: Record<TripFormSection, string | undefined> = {
    basics: undefined,
    travelers: total
      ? `${total} ${total === 1 ? 'viajante no grupo' : 'viajantes no grupo'}`
      : 'Informe a quantidade ou adicione pessoas.',
    details: 'Destinos e descrição.',
    profile: 'Composição do grupo, orçamento, ritmo, interesses e restrições.',
  };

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
          onRevealIssue={(id) => reveal(sectionOfField(id.slice(idPrefix.length + 1)))}
        />

        {section ? (
          TRIP_FORM_SECTIONS.map(({ value, label }) => (
            <Card key={value} hidden={value !== section}>
              <CardHeader>
                <CardTitle as="h2" className="font-display text-lg font-semibold">
                  {label}
                </CardTitle>
                {sectionDescriptions[value] ? (
                  <CardDescription>{sectionDescriptions[value]}</CardDescription>
                ) : null}
              </CardHeader>
              <CardContent className="space-y-5">{sectionFields[value]}</CardContent>
            </Card>
          ))
        ) : (
          <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2 lg:gap-8">
            <div className="min-w-0 space-y-5">{sectionFields.basics}</div>
            <div className="min-w-0 space-y-5">
              <FormDisclosure
                label="Viajantes"
                description={sectionDescriptions.travelers}
                open={travelersOpen}
                onToggle={() => setTravelersOpen(!travelersOpen)}
                keepMounted={false}
                disabled={isSubmitting}
              >
                {sectionFields.travelers}
              </FormDisclosure>
              <FormDisclosure
                label="Sobre a viagem"
                description={sectionDescriptions.details}
                open={detailsOpen}
                onToggle={() => setDetailsOpen(!detailsOpen)}
                disabled={isSubmitting}
              >
                {sectionFields.details}
              </FormDisclosure>
              <FormDisclosure
                label="Perfil da viagem"
                description={sectionDescriptions.profile}
                open={profileOpen}
                onToggle={() => setProfileOpen(!profileOpen)}
                keepMounted={false}
                disabled={isSubmitting}
              >
                {sectionFields.profile}
              </FormDisclosure>
            </div>
          </div>
        )}
        <FormActions>
          <Button type="button" variant="secondary" disabled={isSubmitting} onClick={onCancel}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" isLoading={isSubmitting}>
            {mode === 'create' ? 'Criar viagem' : 'Salvar alterações'}
          </Button>
        </FormActions>
      </form>

      <UnsavedChangesDialog guard={guard} />
    </>
  );
}
