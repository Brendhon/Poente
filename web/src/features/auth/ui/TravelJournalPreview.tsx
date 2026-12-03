import { Sparkles } from 'lucide-react';
import { ProposalItemRow, type ProposalItem } from '@/features/assistant';
import { TripCard, type TripDto } from '@/features/trips';

const NOOP = () => {};

const PREVIEW_TRIP: TripDto = {
  defaultCurrency: 'BRL',
  currencyFractionDigits: 2,
  id: 'preview-lisboa',
  name: 'Outono na Costa Atlântica',
  description: 'Miradouros em Alfama, passeios à beira do Tejo e bate-volta em Sintra.',
  country: { code: 'PT', name: 'Portugal' },
  destinations: ['Lisboa', 'Sintra', 'Cascais'],
  startDate: '2026-10-12',
  endDate: '2026-10-16',
  status: 'active',
  profile: {
    travelerCount: null,
    namedTravelerCount: 0,
    manualTravelerCount: null,
    groupComposition: null,
    budgetTier: null,
    pace: null,
    tripInterests: [],
    groupConstraints: null,
  },
  createdAt: '2026-10-01T12:00:00Z',
  updatedAt: '2026-10-01T12:00:00Z',
};

const PREVIEW_PROPOSAL: ProposalItem = {
  id: 'preview-proposal',
  status: 'pending',
  preview: {
    command: {
      action: 'updateActivity',
      args: { activityId: 'preview-activity' },
    },
    before: {
      title: 'Miradouro de Santa Luzia',
      startTime: '09:30',
      endTime: '11:00',
    },
    after: {
      title: 'Miradouro de Santa Luzia',
      startTime: '10:00',
      endTime: '11:30',
    },
  },
};

export function TravelJournalPreview() {
  return (
    <div
      aria-hidden="true"
      inert
      className="poente-enter poente-enter-delay-2 pointer-events-none select-none space-y-3 motion-reduce:animate-none"
    >
      <TripCard trip={PREVIEW_TRIP} />

      <div className="space-y-2.5 rounded-xl border border-border-strong bg-bg-surface/95 p-3.5">
        <div className="flex items-center gap-2 text-xs font-medium text-accent-text">
          <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Atlas · Proposta de ajuste</span>
        </div>

        <ul className="list-none">
          <ProposalItemRow
            item={PREVIEW_PROPOSAL}
            tripId={PREVIEW_TRIP.id}
            isPending={false}
            onConfirm={NOOP}
            onReject={NOOP}
          />
        </ul>
      </div>
    </div>
  );
}
