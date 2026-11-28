import type { FieldErrors, UseFormRegister } from 'react-hook-form';
import { Button, Field, Input, Select, Textarea } from '@/shared/ui';
import { getCategoryMeta } from '../model/activity-categories';
import { ACTIVITY_NOTES_MAX, type ActivityFormValues } from '../model/activity-form-schema';

interface ActivityDetailsFieldsProps {
  register: UseFormRegister<ActivityFormValues>;
  errors: FieldErrors<ActivityFormValues>;
  idPrefix: string;
  type: ActivityFormValues['type'];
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
  type,
  startDate,
  tripEndDate,
  showEndDate,
  onToggleEndDate,
  onEndDateChange,
  onTimesChange,
  onClearTimes,
  disabled,
}: ActivityDetailsFieldsProps) {
  const category = getCategoryMeta(type);

  return (
    <>
      <Field
        label="Subtipo (opcional)"
        htmlFor={`${idPrefix}-subType`}
        error={errors.subType?.message}
      >
        <Select disabled={disabled} {...register('subType')}>
          <option value="">Sem subtipo específico</option>
          {category.subTypes.map((subType) => (
            <option key={subType.value} value={subType.value}>
              {subType.label}
            </option>
          ))}
        </Select>
      </Field>

      <div className="space-y-2">
        <Button
          type="button"
          variant="secondary"
          aria-expanded={showEndDate}
          aria-controls={`${idPrefix}-endDatePanel`}
          disabled={disabled}
          onClick={onToggleEndDate}
        >
          {showEndDate ? 'Usar a mesma data' : 'Adicionar data de término'}
        </Button>
        <div id={`${idPrefix}-endDatePanel`} hidden={!showEndDate}>
          {showEndDate ? (
            <Field
              label="Data de término"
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
          label="Horário de início (opcional)"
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
          label="Horário de término (opcional)"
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
          Limpar horários
        </Button>
      ) : null}

      <Field label="Notas (opcional)" htmlFor={`${idPrefix}-notes`} error={errors.notes?.message}>
        <Textarea
          rows={3}
          maxLength={ACTIVITY_NOTES_MAX}
          disabled={disabled}
          placeholder="Ex.: Comprar ingressos antecipados."
          {...register('notes')}
        />
      </Field>
    </>
  );
}
