import { useTranslation } from 'react-i18next';
import * as Dialog from '@radix-ui/react-dialog';
import { zodResolver } from '@hookform/resolvers/zod';
import { Pencil, Plus, Trash2, Wallet, X } from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { ROUTES } from '@/shared/routes/routes';
import { formatBudgetAmount } from '@/shared/format/budget-amount';
import { useActiveLocale } from '@/shared/i18n';
import {
  Badge,
  Button,
  Field,
  FormActions,
  Input,
  Select,
  StateFeedback,
  Textarea,
} from '@/shared/ui';
import type { TripExpenseDto } from '../api/trip-expenses-api';
import {
  useCreateTripExpenseMutation,
  useDeleteTripExpenseMutation,
  useUpdateTripExpenseMutation,
} from '../hooks/useTripExpenses';
import { getActivityCategories, getCategoryMeta } from '../model/activity-categories';
import {
  getTripExpenseDeleteErrorMessage,
  getTripExpenseSaveErrorMessage,
} from '../model/trip-errors';
import {
  createTripExpenseSchema,
  toTripExpenseFormValues,
  toTripExpensePayload,
  type TripExpenseFormValues,
} from '../model/trip-expense-schema';
import { ActivityCategoryIcon } from './ActivityCategoryIcon';

import { TRIP_UTILITY_CHIP_CLASS } from './TripWorkspaceActions';

interface TripExpensesDialogProps {
  tripId: string;
  currency: string;
  total?: string;
  average?: string;
  showTravelerLink: boolean;
  itinerarySearch: string;
  fractionDigits?: number;
  expenses: readonly TripExpenseDto[];
}

export function TripExpensesDialog(props: TripExpensesDialogProps) {
  const { t } = useTranslation('trips');
  const locale = useActiveLocale();
  const [open, setOpen] = useState(false);
  const { currency, total } = props;

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button type="button" className={TRIP_UTILITY_CHIP_CLASS}>
          <Wallet className="size-4 shrink-0 text-text-secondary" aria-hidden="true" />
          <span className="shrink-0">{t('budget.label')}</span>
          {total !== undefined && (
            <span className="min-w-0 truncate font-normal tabular-nums text-text-secondary">
              · {formatBudgetAmount(total, currency, locale)}
            </span>
          )}
        </button>
      </Dialog.Trigger>
      {open && <TripExpensesDialogContent {...props} />}
    </Dialog.Root>
  );
}

function TripExpensesDialogContent({
  tripId,
  currency,
  total,
  average,
  showTravelerLink,
  itinerarySearch,
  fractionDigits = 2,
  expenses,
}: TripExpensesDialogProps) {
  const { t } = useTranslation('trips');
  const locale = useActiveLocale();
  const idPrefix = useId();
  const [formTarget, setFormTarget] = useState<TripExpenseDto | 'new' | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<{
    action: 'save' | 'delete';
    cause: unknown;
  } | null>(null);

  const createMutation = useCreateTripExpenseMutation(tripId);
  const updateMutation = useUpdateTripExpenseMutation(tripId);
  const deleteMutation = useDeleteTripExpenseMutation(tripId);
  const isBusy = createMutation.isPending || updateMutation.isPending || deleteMutation.isPending;

  function openNewForm() {
    setActionError(null);
    setPendingDeleteId(null);
    setFormTarget('new');
  }

  function openEditForm(expense: TripExpenseDto) {
    setActionError(null);
    setPendingDeleteId(null);
    setFormTarget(expense);
  }

  async function handleSave(values: TripExpenseFormValues) {
    setActionError(null);
    const payload = toTripExpensePayload(values, currency);
    try {
      if (formTarget && formTarget !== 'new') {
        await updateMutation.mutateAsync({ expenseId: formTarget.id, payload });
      } else {
        await createMutation.mutateAsync(payload);
      }
      setFormTarget(null);
    } catch (error) {
      setActionError({ action: 'save', cause: error });
    }
  }

  async function handleDelete(expenseId: string) {
    setActionError(null);
    try {
      await deleteMutation.mutateAsync(expenseId);
      setPendingDeleteId(null);
      if (formTarget && formTarget !== 'new' && formTarget.id === expenseId) {
        setFormTarget(null);
      }
    } catch (error) {
      setActionError({ action: 'delete', cause: error });
    }
  }

  return (
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-30 bg-black/60 backdrop-blur-[2px]" />
      <Dialog.Content
        onEscapeKeyDown={(event) => {
          if (isBusy) event.preventDefault();
        }}
        onPointerDownOutside={(event) => {
          if (isBusy) event.preventDefault();
        }}
        className="fixed inset-x-0 bottom-0 z-30 max-h-[90dvh] overflow-y-auto rounded-t-2xl border border-border-strong bg-bg-surface p-4 shadow-2xl outline-none sm:inset-auto sm:top-1/2 sm:left-1/2 sm:w-[calc(100%-2rem)] sm:max-w-2xl sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:p-6"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <Dialog.Title className="font-display text-xl font-semibold text-text-primary">
              {t('budget.title')}
            </Dialog.Title>
            <Dialog.Description className="mt-1 text-sm text-text-secondary">
              {t('budget.estimateHint')}
            </Dialog.Description>
          </div>
          <Dialog.Close asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t('action.close')}
              disabled={isBusy}
              className="-mr-2 -mt-2 text-text-secondary hover:text-text-primary"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </Button>
          </Dialog.Close>
        </div>

        <section
          aria-label={t('budget.summary')}
          className="mt-4 rounded-xl border border-border-subtle bg-bg-elevated/50 p-3"
        >
          {total === undefined ? (
            <p className="text-sm text-text-secondary">{t('budget.noAmounts')}</p>
          ) : (
            <>
              <dl className="flex flex-wrap gap-x-8 gap-y-3 text-sm">
                <div>
                  <dt className="text-text-secondary">{t('budget.estimatedTotal')}</dt>
                  <dd className="font-semibold tabular-nums">
                    {formatBudgetAmount(total, currency, locale)}
                  </dd>
                </div>
                {average !== undefined && (
                  <div>
                    <dt className="text-text-secondary">{t('budget.estimatedAverage')}</dt>
                    <dd className="font-semibold tabular-nums">
                      {formatBudgetAmount(average, currency, locale)}
                    </dd>
                  </div>
                )}
              </dl>
              {showTravelerLink && (
                <Link
                  to={{ pathname: ROUTES.tripTravelers(tripId), search: itinerarySearch }}
                  className="inline-flex min-h-11 items-center text-sm text-accent-text underline"
                >
                  {t('budget.addTravelersForAverage')}
                </Link>
              )}
            </>
          )}
        </section>

        <div className="mt-5 space-y-4">
          <h2 className="font-display text-base font-semibold">{t('budget.generalCosts')}</h2>
          {actionError ? (
            <StateFeedback
              variant="error"
              title={t('budget.error')}
              description={
                actionError.action === 'save'
                  ? getTripExpenseSaveErrorMessage(actionError.cause, t)
                  : getTripExpenseDeleteErrorMessage(actionError.cause, t)
              }
            />
          ) : null}

          {formTarget !== null ? (
            <TripExpenseForm
              key={formTarget === 'new' ? 'new' : formTarget.id}
              idPrefix={idPrefix}
              currency={currency}
              fractionDigits={fractionDigits}
              initialExpense={formTarget === 'new' ? undefined : formTarget}
              isSubmitting={createMutation.isPending || updateMutation.isPending}
              onSubmit={handleSave}
              onCancel={() => {
                setActionError(null);
                setFormTarget(null);
              }}
            />
          ) : (
            <div className="flex justify-end">
              <Button
                variant="primary"
                size="sm"
                disabled={isBusy}
                leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
                onClick={openNewForm}
              >
                {t('budget.addGeneralCost')}
              </Button>
            </div>
          )}

          {expenses.length > 0 ? (
            <ul className="space-y-2.5" aria-label={t('budget.list')}>
              {expenses.map((expense) => {
                const categoryMeta = getCategoryMeta(expense.category, locale);
                const confirmingDelete = pendingDeleteId === expense.id;
                return (
                  <li
                    key={expense.id}
                    className="rounded-xl border border-border-subtle bg-bg-elevated/70 p-3.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant={categoryMeta.badgeVariant} size="sm">
                            <ActivityCategoryIcon type={expense.category} className="h-3 w-3" />
                            {categoryMeta.label}
                          </Badge>
                          <span className="text-sm font-semibold tabular-nums text-text-primary">
                            {formatBudgetAmount(expense.costAmount, currency, locale)}
                          </span>
                        </div>
                        <p className="text-sm font-medium text-text-primary wrap-anywhere">
                          {expense.title}
                        </p>
                        {expense.notes ? (
                          <p className="text-xs leading-relaxed text-text-secondary wrap-anywhere">
                            {expense.notes}
                          </p>
                        ) : null}
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                        {confirmingDelete ? (
                          <>
                            <Button
                              variant="danger"
                              size="sm"
                              isLoading={deleteMutation.isPending}
                              disabled={isBusy}
                              onClick={() => void handleDelete(expense.id)}
                            >
                              {t('budget.confirmDelete')}
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={isBusy}
                              onClick={() => setPendingDeleteId(null)}
                            >
                              {t('action.cancel')}
                            </Button>
                          </>
                        ) : (
                          <>
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={isBusy}
                              leftIcon={<Pencil className="h-3.5 w-3.5" aria-hidden="true" />}
                              onClick={() => openEditForm(expense)}
                            >
                              {t('action.edit')}
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={isBusy}
                              className="text-danger hover:text-danger"
                              leftIcon={<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
                              onClick={() => {
                                setActionError(null);
                                setPendingDeleteId(expense.id);
                              }}
                            >
                              {t('action.delete')}
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : formTarget === null ? (
            <div className="rounded-xl border border-dashed border-border-subtle bg-bg-elevated/40 p-5 text-center">
              <p className="text-sm font-medium text-text-primary">{t('budget.noGeneralCosts')}</p>
              <p className="mt-1 text-xs text-text-secondary">{t('budget.generalCostsHint')}</p>
            </div>
          ) : null}
        </div>
      </Dialog.Content>
    </Dialog.Portal>
  );
}

interface TripExpenseFormProps {
  idPrefix: string;
  currency: string;
  fractionDigits: number;
  initialExpense?: TripExpenseDto;
  isSubmitting: boolean;
  onSubmit: (values: TripExpenseFormValues) => Promise<void>;
  onCancel: () => void;
}

function TripExpenseForm({
  idPrefix,
  currency,
  fractionDigits,
  initialExpense,
  isSubmitting,
  onSubmit,
  onCancel,
}: TripExpenseFormProps) {
  const { t } = useTranslation('trips');
  const locale = useActiveLocale();
  const schema = useMemo(
    () => createTripExpenseSchema(t, currency, fractionDigits),
    [t, currency, fractionDigits],
  );

  const { register, handleSubmit, formState } = useForm<TripExpenseFormValues>({
    resolver: zodResolver(schema, { error: () => t('validation.invalidField') }),
    defaultValues: toTripExpenseFormValues(initialExpense),
  });

  const { errors } = formState;
  const isEditing = Boolean(initialExpense);

  return (
    <form
      noValidate
      onSubmit={handleSubmit(onSubmit)}
      className="space-y-3 rounded-xl border border-border-strong bg-bg-elevated p-4"
    >
      <h3 className="text-sm font-semibold text-text-primary">
        {isEditing ? t('budget.editCost') : t('budget.newCost')}
      </h3>

      <Field
        label={t('form.description')}
        htmlFor={`${idPrefix}-title`}
        required
        error={errors.title?.message}
      >
        <Input
          id={`${idPrefix}-title`}
          placeholder={t('budget.costExample')}
          maxLength={200}
          disabled={isSubmitting}
          {...register('title')}
        />
      </Field>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field
          label={t('activity.category')}
          htmlFor={`${idPrefix}-category`}
          required
          error={errors.category?.message}
        >
          <Select id={`${idPrefix}-category`} disabled={isSubmitting} {...register('category')}>
            {getActivityCategories(locale).map((cat) => (
              <option key={cat.value} value={cat.value}>
                {cat.label}
              </option>
            ))}
          </Select>
        </Field>

        <Field
          label={t('budget.estimatedAmount', { currency })}
          htmlFor={`${idPrefix}-costAmount`}
          required
          error={errors.costAmount?.message}
        >
          <Input
            id={`${idPrefix}-costAmount`}
            inputMode={fractionDigits === 0 ? 'numeric' : 'decimal'}
            placeholder={fractionDigits === 0 ? '0' : '0,00'}
            disabled={isSubmitting}
            {...register('costAmount')}
          />
        </Field>
      </div>

      <Field
        label={t('activity.notes')}
        htmlFor={`${idPrefix}-notes`}
        error={errors.notes?.message}
      >
        <Textarea
          id={`${idPrefix}-notes`}
          rows={2}
          maxLength={2000}
          placeholder={t('budget.costNotesHint')}
          disabled={isSubmitting}
          {...register('notes')}
        />
      </Field>

      <FormActions divided={false} className="gap-2 pt-1">
        <Button variant="secondary" size="sm" disabled={isSubmitting} onClick={onCancel}>
          {t('action.cancel')}
        </Button>
        <Button type="submit" variant="primary" size="sm" isLoading={isSubmitting}>
          {isEditing ? t('action.save') : t('budget.addCost')}
        </Button>
      </FormActions>
    </form>
  );
}
