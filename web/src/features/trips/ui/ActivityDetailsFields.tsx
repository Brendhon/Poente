import { useTranslation } from 'react-i18next';
import type { FieldErrors, UseFormRegister } from 'react-hook-form';
import { Button, Field, Input, Textarea } from '@/shared/ui';
import { ACTIVITY_NOTES_MAX, type ActivityFormValues } from '../model/activity-form-schema';

interface ActivityDetailsFieldsProps {
  register: UseFormRegister<ActivityFormValues>;
  errors: FieldErrors<ActivityFormValues>;
  idPrefix: string;
  startDate: string;
  tripEndDate: string;
  showEndDate: boolean;
  onToggleEndDate: () => void;
  onEndDateChange: () => void;
  onTimesChange: () => void;
  onClearTimes?: () => void;
  disabled: boolean;
}

export function ActivityDetailsFields({
  register,
  errors,
  idPrefix,
  startDate,
  tripEndDate,
  showEndDate,
  onToggleEndDate,
  onEndDateChange,
  onTimesChange,
  onClearTimes,
  disabled,
}: ActivityDetailsFieldsProps) {
  const { t } = useTranslation('trips');
  return (
    <>
      <div className="space-y-2">
        <Button
          type="button"
          variant="secondary"
          aria-expanded={showEndDate}
          aria-controls={`${idPrefix}-endDatePanel`}
          disabled={disabled}
          onClick={onToggleEndDate}
        >
          {showEndDate ? t('activity.sameDate') : t('activity.addEndDate')}
        </Button>
        <div id={`${idPrefix}-endDatePanel`} hidden={!showEndDate}>
          {showEndDate ? (
            <Field
              label={t('activity.endDate')}
              htmlFor={`${idPrefix}-endDate`}
              required
              error={errors.endDate?.message}
            >
              <Input
                type="date"
                min={startDate}
                max={tripEndDate}
                disabled={disabled}
                {...register('endDate', { onChange: onEndDateChange })}
              />
            </Field>
          ) : null}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field
          label={t('activity.startTimeOptional')}
          htmlFor={`${idPrefix}-startTime`}
          error={errors.startTime?.message}
        >
          <Input
            type="time"
            disabled={disabled}
            {...register('startTime', { onChange: onTimesChange })}
          />
        </Field>
        <Field
          label={t('activity.endTimeOptional')}
          htmlFor={`${idPrefix}-endTime`}
          error={errors.endTime?.message}
        >
          <Input
            type="time"
            disabled={disabled}
            {...register('endTime', { onChange: onTimesChange })}
          />
        </Field>
      </div>
      {onClearTimes ? (
        <Button type="button" variant="ghost" disabled={disabled} onClick={onClearTimes}>
          {t('activity.clearTimes')}
        </Button>
      ) : null}

      <Field
        label={t('activity.notesOptional')}
        htmlFor={`${idPrefix}-notes`}
        error={errors.notes?.message}
      >
        <Textarea
          rows={3}
          maxLength={ACTIVITY_NOTES_MAX}
          disabled={disabled}
          placeholder={t('activity.notesExample')}
          {...register('notes')}
        />
      </Field>
    </>
  );
}
