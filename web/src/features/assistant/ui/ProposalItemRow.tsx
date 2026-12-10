import {
  UserPlus,
  UserRoundPen,
  UserMinus,
  ArrowRight,
  CalendarClock,
  CalendarPlus,
  Check,
  ExternalLink,
  Luggage,
  Pencil,
  Trash2,
  UserRound,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useActiveLocale } from '@/shared/i18n';
import { ROUTES } from '@/shared/routes/routes';
import { Badge, Button, cn } from '@/shared/ui';
import type { ProposalAction, ProposalItem } from '../model/atlas-types';
import {
  ACTION_LABELS,
  describeChanges,
  itemTitle,
  moveConflicts,
  proposedTravelers,
} from '../model/proposal-view';

const ACTION_ICONS: Record<ProposalAction, LucideIcon> = {
  createTrip: Luggage,
  updateTrip: Pencil,
  deleteTrip: Trash2,
  createActivity: CalendarPlus,
  updateActivity: Pencil,
  deleteActivity: Trash2,
  createExpense: Wallet,
  updateExpense: Pencil,
  deleteExpense: Trash2,
  moveActivities: CalendarClock,
  addTraveler: UserPlus,
  updateTraveler: UserRoundPen,
  removeTraveler: UserMinus,
  reuseTraveler: UserPlus,
  removeSavedTraveler: UserMinus,
  updateProfile: UserRound,
};

const STATUS_BADGES = {
  confirmed: { label: 'Confirmado', variant: 'success' },
  rejected: { label: 'Recusado', variant: 'neutral' },
  unavailable: { label: 'Indisponível', variant: 'warning' },
  superseded: { label: 'Substituída', variant: 'neutral' },
  pending: { label: 'Não decidida', variant: 'neutral' },
} as const;

function activityIdOf(item: ProposalItem): string | null {
  const { action, args } = item.preview.command;
  if (action === 'moveActivities') return item.id;
  if (action === 'updateActivity' && typeof args?.activityId === 'string') return args.activityId;
  return null;
}

export interface ProposalItemRowProps {
  item: ProposalItem;
  tripId: string | null;
  isPending: boolean;
  /** An archived conversation: a pending item stays undecided, with no actions. */
  readOnly?: boolean;
  onConfirm: () => void;
  onReject: () => void;
}

/** One proposed change: what it targets, what changes, its outcome or its actions. */
export function ProposalItemRow({
  item,
  tripId,
  isPending,
  readOnly = false,
  onConfirm,
  onReject,
}: ProposalItemRowProps) {
  const activeLocale = useActiveLocale();
  const { action, args } = item.preview.command;
  const quoteLocale = args?.trivagoQuoteLocale;
  const locale = quoteLocale === 'pt-BR' || quoteLocale === 'en' ? quoteLocale : activeLocale;
  const { t } = useTranslation(undefined, { lng: locale });
  const actionLabel =
    action === 'addTraveler' && args?.alreadyCounted === true
      ? 'Identificar viajante'
      : ACTION_LABELS[action];
  const Icon = ACTION_ICONS[action];
  const changes = describeChanges(item, locale);
  const travelers = proposedTravelers(item, locale);
  const decidable = item.status === 'pending' && !readOnly;
  const status = decidable ? null : STATUS_BADGES[item.status];
  const activityId = activityIdOf(item);
  return (
    <li
      key={item.id}
      className={cn(
        'space-y-2 rounded-lg border border-border-subtle bg-bg-elevated/60 p-3',
        !decidable && 'opacity-80',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-2">
          <Icon
            className={cn(
              'mt-0.5 h-4 w-4 shrink-0',
              action.startsWith('delete') || action === 'removeSavedTraveler'
                ? 'text-danger'
                : 'text-accent-text',
            )}
            aria-hidden="true"
          />
          <div className="min-w-0">
            <p className="text-xs font-medium text-text-secondary">{actionLabel}</p>
            <h3 className="break-words text-sm font-medium text-text-primary">{itemTitle(item)}</h3>
          </div>
        </div>
        {status ? (
          <Badge variant={status.variant} size="sm">
            {status.label}
          </Badge>
        ) : null}
      </div>

      {item.preview.before?.overlappingAccommodation === true && (
        <p className="rounded-md bg-bg-surface px-2 py-1.5 text-xs text-text-primary">
          {t('lodging.overlap')}
        </p>
      )}
      {changes.length > 0 ? (
        <dl className="space-y-1 text-xs">
          {changes.map((change) => (
            <div key={change.label} className="flex flex-wrap items-baseline gap-x-2">
              <dt className="text-text-secondary">{change.label}</dt>
              <dd className="flex min-w-0 flex-wrap items-baseline gap-1.5 text-text-primary">
                {change.before !== undefined ? (
                  <>
                    <span className="text-text-secondary line-through">{change.before}</span>
                    <ArrowRight className="h-3 w-3 shrink-0 self-center" aria-label="para" />
                  </>
                ) : null}
                <span className="break-words">{change.after}</span>
              </dd>
            </div>
          ))}
        </dl>
      ) : null}

      {travelers.length > 0 ? (
        <div className="space-y-1.5 text-xs">
          <p className="text-text-secondary">Viajantes</p>
          <ul className="space-y-1.5">
            {travelers.map((traveler, index) => {
              const details = [
                traveler.ageGroup,
                traveler.preferredPace
                  ? `Ritmo ${traveler.preferredPace.toLowerCase()}`
                  : undefined,
                traveler.mobilityAccessibility,
                traveler.travelInterests,
                traveler.notes,
              ]
                .filter(Boolean)
                .join(' · ');
              return (
                <li
                  key={`${traveler.name}-${index}`}
                  className="rounded-md border border-border-subtle bg-bg-surface/70 px-2.5 py-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="font-medium text-text-primary">{traveler.name}</span>
                    {traveler.reused ? (
                      <Badge variant="neutral" size="sm">
                        Perfil salvo
                      </Badge>
                    ) : traveler.saveForFuture ? (
                      <Badge variant="neutral" size="sm">
                        Salvar na conta
                      </Badge>
                    ) : null}
                  </div>
                  {details ? (
                    <p className="mt-0.5 break-words text-text-secondary">{details}</p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      {action === 'removeSavedTraveler' && (
        <p className="text-xs text-text-secondary">As cópias nas viagens serão preservadas.</p>
      )}

      {decidable && moveConflicts(item).length > 0 ? (
        <p className="text-xs text-warning">Cria conflito de horário com outra atividade.</p>
      ) : null}

      {item.status === 'confirmed' && item.tripId && item.tripId !== tripId ? (
        <Link
          to={ROUTES.tripDetails(item.tripId, { atlas: true })}
          className="inline-flex min-h-11 items-center gap-1.5 text-xs font-medium text-accent-text hover:underline sm:min-h-0"
        >
          <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Abrir viagem
        </Link>
      ) : null}
      {item.status === 'confirmed' && tripId && activityId ? (
        <Link
          to={ROUTES.tripDetails(tripId, { activityId, atlas: true })}
          className="inline-flex min-h-11 items-center gap-1.5 text-xs font-medium text-accent-text hover:underline sm:min-h-0"
        >
          Ver no roteiro
        </Link>
      ) : null}

      {decidable ? (
        <div className="flex flex-wrap gap-2 pt-1">
          <Button
            variant="ghost"
            size="sm"
            disabled={isPending}
            leftIcon={<X className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={onReject}
          >
            Recusar
          </Button>
          <Button
            variant={action === 'deleteTrip' ? 'danger' : 'secondary'}
            size="sm"
            disabled={isPending}
            leftIcon={<Check className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={onConfirm}
          >
            {action === 'deleteTrip' ? 'Revisar exclusão' : 'Confirmar'}
          </Button>
        </div>
      ) : null}
    </li>
  );
}
