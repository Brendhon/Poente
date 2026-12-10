import { useTranslation } from 'react-i18next';
import { ActivityDayAgenda } from './ActivityDayAgenda';
import { zodResolver } from '@hookform/resolvers/zod';
import { useId, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useUnsavedChangesGuard } from '@/shared/hooks/useUnsavedChangesGuard';
import { useActiveLocale } from '@/shared/i18n';
import {
  Button,
  FormActions,
  Field,
  FormDisclosure,
  FormValidationSummary,
  Input,
  Select,
  UnsavedChangesDialog,
} from '@/shared/ui';
import {
  ACTIVITY_STATUSES,
  type ActivityDto,
  type ActivityMutationPayload,
  type ActivityPlaceDto,
} from '../api/activities-api';
import type { TripDto } from '../api/trips-api';
import { getActivityCategories, isValidActivitySubType } from '../model/activity-categories';
import { countryDisplayName } from '../model/countries';
import {
  createActivityFormSchema,
  toActivityFormValues,
  toActivityMutationPayload,
  type ActivityFormValues,
} from '../model/activity-form-schema';
import { DEFAULT_TRIP_CURRENCY } from '../model/trip-form-schema';
import { formatTripDateRange } from '../model/trip-dates';
import { ActivityDetailsFields } from './ActivityDetailsFields';
import { ActivityPlaceSearch } from './ActivityPlaceSearch';
import { PreviousPlacesList } from './PreviousPlacesList';

export interface ActivityFormSubmitHelpers {
  allowNextNavigation: () => void;
}

interface ActivityFormProps {
  mode: 'create' | 'edit';
  trip: TripDto;
  initialActivity?: ActivityDto;
  prefillDate?: string | null;
  isSubmitting: boolean;
  submitError?: string | null;
  onSubmit: (payload: ActivityMutationPayload, helpers: ActivityFormSubmitHelpers) => Promise<void>;
  onCancel: () => void;
}

const DETAIL_FIELDS = ['endDate', 'startTime', 'endTime', 'notes'] as const;

export function ActivityForm({
  mode,
  trip,
  initialActivity,
  prefillDate,
  isSubmitting,
  submitError,
  onSubmit,
  onCancel,
}: ActivityFormProps) {
  const { t } = useTranslation('trips');
  const locale = useActiveLocale();
  const idPrefix = useId();
  const [cost] = useState({
    currency: trip.defaultCurrency ?? DEFAULT_TRIP_CURRENCY,
    fractionDigits: trip.currencyFractionDigits ?? 2,
  });
  const hasMultipleDays = Boolean(
    initialActivity && initialActivity.startDate !== initialActivity.endDate,
  );
  const [showEndDate, setShowEndDate] = useState(hasMultipleDays);
  const endDateIsAutomatic = useRef(!hasMultipleDays);
  const suggestedTitle = useRef(initialActivity?.place?.displayName);
  const [showPlaceSearch, setShowPlaceSearch] = useState(false);
  const [isResolvingPlace, setIsResolvingPlace] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(
    hasMultipleDays ||
      Boolean(initialActivity?.startTime || initialActivity?.endTime || initialActivity?.notes),
  );
  const [invalidAttempt, setInvalidAttempt] = useState(0);

  const schema = useMemo(
    () =>
      createActivityFormSchema(
        t,
        { startDate: trip.startDate, endDate: trip.endDate },
        cost.currency,
        cost.fractionDigits,
        locale,
      ),
    [t, trip.startDate, trip.endDate, cost, locale],
  );
  const { register, control, handleSubmit, setValue, getValues, setFocus, trigger, formState } =
    useForm<ActivityFormValues>({
      resolver: zodResolver(schema, { error: () => t('validation.invalidField') }),
      defaultValues: toActivityFormValues({
        activity: initialActivity,
        tripStartDate: trip.startDate,
        tripEndDate: trip.endDate,
        prefillDate,
      }),
      shouldFocusError: false,
    });

  const { errors, isDirty, dirtyFields } = formState;
  const [title, type, place, startDate, startTime, endTime] = useWatch({
    control,
    name: ['title', 'type', 'place', 'startDate', 'startTime', 'endTime'],
  });
  const guard = useUnsavedChangesGuard({ isDirty });
  const hasDetailsErrors = DETAIL_FIELDS.some((name) => errors[name]);
  const issues = (
    ['title', 'type', 'startDate', 'status', 'costAmount', ...DETAIL_FIELDS] as const
  ).flatMap((name) => {
    const message = errors[name]?.message;
    if (!message || (name === 'endDate' && !showEndDate)) return [];
    return [{ id: `${idPrefix}-${name}`, message }];
  });

  function handleCategoryChange(event: ChangeEvent<HTMLSelectElement>) {
    const nextCategory = event.target.value as ActivityFormValues['type'];
    if (!isValidActivitySubType(nextCategory, getValues('subType'))) {
      setValue('subType', '', { shouldDirty: true, shouldValidate: true });
    }
  }

  function handleSelectPlace(selectedPlace: ActivityPlaceDto) {
    const currentTitle = getValues('title').trim();
    setValue('place', selectedPlace, { shouldDirty: true });
    if (!currentTitle || currentTitle === suggestedTitle.current) {
      setValue('title', selectedPlace.displayName, { shouldDirty: true, shouldValidate: true });
      suggestedTitle.current = selectedPlace.displayName;
    }
    if (
      !getValues('subType') &&
      selectedPlace.primaryType &&
      isValidActivitySubType(getValues('type'), selectedPlace.primaryType)
    ) {
      setValue('subType', selectedPlace.primaryType, { shouldDirty: true, shouldValidate: true });
    }
    document.getElementById(`${idPrefix}-place`)?.focus();
    setShowPlaceSearch(false);
  }

  function handleUseQueryAsTitle(query: string) {
    setValue('title', query, { shouldDirty: true, shouldValidate: true });
    setFocus('title');
    setShowPlaceSearch(false);
  }

  function validateSchedule() {
    void trigger(
      showEndDate
        ? ['startDate', 'endDate', 'startTime', 'endTime']
        : ['startDate', 'startTime', 'endTime'],
    );
  }

  function handleStartDateChange(event: ChangeEvent<HTMLInputElement>) {
    if (endDateIsAutomatic.current) {
      setValue('endDate', event.target.value, { shouldDirty: true });
    }
    validateSchedule();
  }

  function handleToggleEndDate() {
    if (showEndDate) {
      endDateIsAutomatic.current = true;
      setValue('endDate', getValues('startDate'), { shouldDirty: true });
      void trigger(['endDate', 'startTime', 'endTime']);
    }
    setShowEndDate(!showEndDate);
  }

  function handleClearTimes() {
    setValue('startTime', '', { shouldDirty: true });
    setValue('endTime', '', { shouldDirty: true });
    void trigger(['startTime', 'endTime']);
  }

  return (
    <>
      <form
        noValidate
        className="grid min-w-0 grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-x-8"
        onSubmit={handleSubmit(
          async (values) => {
            if (!isSubmitting && !isResolvingPlace) {
              await onSubmit(
                toActivityMutationPayload(
                  values,
                  mode === 'create' || !!dirtyFields.status,
                  dirtyFields.costAmount ? cost.currency : undefined,
                ),
                guard,
              );
            }
          },
          (invalidFields) => {
            if (
              DETAIL_FIELDS.some(
                (name) => invalidFields[name] && (name !== 'endDate' || showEndDate),
              )
            ) {
              setDetailsOpen(true);
            }
            setInvalidAttempt((count) => count + 1);
          },
        )}
      >
        <div className="min-w-0 space-y-4">
          {submitError ? (
            <div
              role="alert"
              className="rounded-lg border border-danger/40 bg-danger-soft px-4 py-3 text-sm text-danger"
            >
              {submitError}
            </div>
          ) : null}
          <FormValidationSummary
            attempt={invalidAttempt}
            issues={issues}
            onRevealIssue={(id) => {
              if (DETAIL_FIELDS.some((name) => id === `${idPrefix}-${name}`)) setDetailsOpen(true);
            }}
          />

          <Field
            label={t('activity.title')}
            htmlFor={`${idPrefix}-title`}
            required
            error={errors.title?.message}
          >
            <Input
              type="text"
              autoFocus={mode === 'create'}
              disabled={isSubmitting}
              placeholder={t('activity.titleExample')}
              {...register('title')}
            />
          </Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field
              label={t('activity.category')}
              htmlFor={`${idPrefix}-type`}
              required
              error={errors.type?.message}
            >
              <Select
                disabled={isSubmitting}
                {...register('type', { onChange: handleCategoryChange })}
              >
                {getActivityCategories(locale).map((category) => (
                  <option key={category.value} value={category.value}>
                    {category.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field
              label={showEndDate ? t('activity.startDate') : t('activity.date')}
              htmlFor={`${idPrefix}-startDate`}
              required
              hint={t('activity.tripDates', {
                dates: formatTripDateRange(trip.startDate, trip.endDate, locale),
              })}
              error={errors.startDate?.message}
            >
              <Input
                type="date"
                min={trip.startDate}
                max={trip.endDate}
                disabled={isSubmitting}
                {...register('startDate', { onChange: handleStartDateChange })}
              />
            </Field>
          </div>
          <Field
            label={t('activity.status')}
            htmlFor={`${idPrefix}-status`}
            error={errors.status?.message}
          >
            <Select disabled={isSubmitting} {...register('status')}>
              {ACTIVITY_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {t(`activityStatus.${status}`)}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label={t('activity.costOptional', { currency: cost.currency })}
            hint={t('activity.costHint')}
            htmlFor={`${idPrefix}-costAmount`}
            error={errors.costAmount?.message}
          >
            <Input
              type="text"
              inputMode="decimal"
              maxLength={17}
              disabled={isSubmitting}
              {...register('costAmount')}
            />
          </Field>
        </div>
        <div className="min-w-0 space-y-4">
          <FormDisclosure
            id={`${idPrefix}-place`}
            label={
              place ? t('activity.place', { place: place.displayName }) : t('activity.findPlace')
            }
            open={showPlaceSearch}
            onToggle={() => {
              if (showPlaceSearch) setIsResolvingPlace(false);
              setShowPlaceSearch(!showPlaceSearch);
            }}
            keepMounted={false}
            disabled={isSubmitting}
          >
            {place ? null : (
              <div className="mb-4">
                <PreviousPlacesList
                  tripId={trip.id}
                  disabled={isSubmitting || isResolvingPlace}
                  onSelectPlace={handleSelectPlace}
                />
              </div>
            )}
            <ActivityPlaceSearch
              activityType={type}
              selectedPlace={place}
              tripCountryName={countryDisplayName(trip.country, locale)}
              onSelectPlace={handleSelectPlace}
              onClearPlace={() => setValue('place', null, { shouldDirty: true })}
              onUseQueryAsTitle={title.trim() ? undefined : handleUseQueryAsTitle}
              onDetailsPendingChange={setIsResolvingPlace}
              disabled={isSubmitting}
            />
          </FormDisclosure>

          <FormDisclosure
            label={t('activity.moreDetails')}
            description={t('activity.moreDetailsHint')}
            open={detailsOpen}
            onToggle={() => setDetailsOpen(!detailsOpen)}
            disabled={isSubmitting}
          >
            <ActivityDetailsFields
              register={register}
              errors={errors}
              idPrefix={idPrefix}
              startDate={startDate || trip.startDate}
              tripEndDate={trip.endDate}
              showEndDate={showEndDate}
              onToggleEndDate={handleToggleEndDate}
              onEndDateChange={() => {
                endDateIsAutomatic.current = false;
                validateSchedule();
              }}
              onTimesChange={() => void trigger(['startTime', 'endTime'])}
              onClearTimes={startTime || endTime ? handleClearTimes : undefined}
              disabled={isSubmitting}
            />
          </FormDisclosure>
          {hasDetailsErrors && !detailsOpen ? (
            <p className="text-xs font-medium text-danger">{t('activity.reviewMoreDetails')}</p>
          ) : null}
        </div>
        <div className="min-w-0 lg:sticky lg:top-20 lg:col-start-2 lg:row-span-3 lg:row-start-1">
          <ActivityDayAgenda tripId={trip.id} date={startDate} activityId={initialActivity?.id} />
        </div>
        <FormActions>
          <Button type="button" variant="secondary" disabled={isSubmitting} onClick={onCancel}>
            {t('action.cancel')}
          </Button>
          <Button
            type="submit"
            variant="primary"
            isLoading={isSubmitting}
            disabled={isResolvingPlace}
          >
            {mode === 'create' ? t('activity.addToItinerary') : t('action.save')}
          </Button>
        </FormActions>
      </form>
      <UnsavedChangesDialog guard={guard} />
    </>
  );
}
