import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import type { TravelerCandidate } from '@/features/profile';
import {
  refreshTravelerReviews,
  type CreateTripPayload,
  type DraftTraveler,
  type TravelerPayload,
} from '../api/trips-api';
import { isTravelerReviewRecoverable } from '../model/trip-form-schema';

export function useCreateTripRoster({
  revealTravelers,
  decrementManualCount,
}: {
  revealTravelers: () => void;
  decrementManualCount: () => void;
}) {
  const { t } = useTranslation('trips');
  const [roster, setRoster] = useState<DraftTraveler[]>([]);
  const [reviewNotice, setReviewNotice] = useState<
    'traveler.removeUnavailable' | 'traveler.preferencesStale' | 'traveler.preferencesError'
  >();
  const [travelerDraftDirty, setTravelerDraftDirty] = useState(false);

  function saveTraveler(payload: TravelerPayload, id?: string, alreadyCounted?: boolean) {
    if (alreadyCounted) decrementManualCount();
    setRoster((current) =>
      id
        ? current.map((person) => (person.id === id ? { ...person, ...payload } : person))
        : [...current, { ...payload, id: crypto.randomUUID() }],
    );
  }

  function pickTravelers(people: TravelerCandidate[], alreadyCounted: boolean) {
    if (alreadyCounted) decrementManualCount();
    setRoster((current) => [
      ...current,
      ...people.map(({ details, personKey, reference }) => ({
        ...details,
        personKey,
        id: crypto.randomUUID(),
        reuse: { reference, details },
      })),
    ]);
  }

  function removeTraveler(id: string) {
    setRoster((current) => current.filter((person) => person.id !== id));
    setReviewNotice(undefined);
  }

  function prepareRosterSubmission() {
    if (roster.some((person) => person.reuseUnavailable)) {
      revealTravelers();
      setReviewNotice('traveler.removeUnavailable');
      return false;
    }
    setReviewNotice(undefined);
    return true;
  }

  async function recoverStaleReview(cause: unknown, payload: CreateTripPayload) {
    if (!isTravelerReviewRecoverable(cause, payload)) throw cause;
    revealTravelers();
    try {
      const replacements = await refreshTravelerReviews(roster);
      setRoster(replacements);
      setReviewNotice(
        replacements.some((person) => person.reuseUnavailable)
          ? 'traveler.removeUnavailable'
          : 'traveler.preferencesStale',
      );
    } catch {
      setReviewNotice('traveler.preferencesError');
    }
  }

  return {
    roster,
    reviewNotice: reviewNotice ? t(reviewNotice) : undefined,
    travelerDraftDirty,
    setTravelerDraftDirty,
    saveTraveler,
    pickTravelers,
    removeTraveler,
    prepareRosterSubmission,
    recoverStaleReview,
  };
}
