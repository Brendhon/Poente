import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo, useState, type FormEvent, type RefObject } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Button, ConfirmDialog, Field, Input, Select, Textarea } from '@/shared/ui';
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
  const [destinationDraft, setDestinationDraft] = useState('');

  const { register, control, handleSubmit, setValue, getValues, reset, formState } =
    useForm<TripFormValues>({
      resolver: zodResolver(tripFormSchema),
      defaultValues: toTripFormValues(initialTrip),
    });

  // Read isDirty during render so React Hook Form's Proxy starts tracking dirty state immediately.
  const { errors, isDirty } = formState;
  const destinations = useWatch({ control, name: 'destinations' });
  const hasUnsavedChanges = isDirty || destinationDraft.trim().length > 0;

  const { isPromptOpen, confirmLeave, cancelLeave, allowNextNavigation } = useUnsavedChangesGuard({
    isDirty: hasUnsavedChanges,
    externalBypassRef,
  });

  const countryOptions = useMemo(
    () => getCountryOptions(initialTrip?.country),
    [initialTrip?.country],
  );

  function resetWithValues(values: TripFormValues) {
    setDestinationDraft('');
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

    await handleSubmit(async (values) => {
      const payload = toTripMutationPayload(values, initialTrip?.country);
      await onSubmit(payload, { allowNextNavigation, resetWithValues });
    })(event);
  }

  const destinationsError =
    errors.destinations?.message ??
    errors.destinations?.find?.((item) => Boolean(item?.message))?.message;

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

        <Field label="Nome da viagem" required error={errors.name?.message}>
          <Input
            type="text"
            autoFocus={mode === 'create'}
            disabled={isSubmitting}
            placeholder="Ex.: Férias em Portugal"
            {...register('name')}
          />
        </Field>

        <Field label="País principal" required error={errors.countryCode?.message}>
          <Select disabled={isSubmitting} {...register('countryCode')}>
            <option value="">Selecione um país</option>
            {countryOptions.map((country) => (
              <option key={country.code} value={country.code}>
                {country.name}
              </option>
            ))}
          </Select>
        </Field>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Data de início" required error={errors.startDate?.message}>
            <Input type="date" disabled={isSubmitting} {...register('startDate')} />
          </Field>

          <Field label="Data de término" required error={errors.endDate?.message}>
            <Input type="date" disabled={isSubmitting} {...register('endDate')} />
          </Field>
        </div>

        <DestinationsField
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
          hint="Se preenchida, informe entre 10 e 1000 caracteres."
          error={errors.description?.message}
        >
          <Textarea
            rows={4}
            disabled={isSubmitting}
            placeholder="Ex.: Roteiro de dez dias entre Lisboa e Porto com foco em gastronomia e caminhadas."
            {...register('description')}
          />
        </Field>

        <TripProfileSection
          register={register}
          control={control}
          errors={errors}
          defaultOpen={mode === 'edit' && hasTripProfileData(initialTrip?.profile)}
          disabled={isSubmitting}
        />

        <div className="flex flex-col-reverse gap-3 border-t border-border-subtle pt-5 sm:flex-row sm:justify-end">
          <Button type="button" variant="secondary" disabled={isSubmitting} onClick={onCancel}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" isLoading={isSubmitting}>
            {mode === 'create' ? 'Criar viagem' : 'Salvar alterações'}
          </Button>
        </div>
      </form>

      <ConfirmDialog
        open={isPromptOpen}
        onOpenChange={(open) => {
          if (!open) {
            cancelLeave();
          }
        }}
        title="Descartar alterações não salvas?"
        description="Você tem alterações pendentes neste formulário. Se sair agora, o que foi modificado será perdido."
        confirmLabel="Sair sem salvar"
        cancelLabel="Continuar editando"
        variant="danger"
        onConfirm={confirmLeave}
      />
    </>
  );
}
