import { TRAVEL_INTEREST_OPTIONS } from './profile-options';

export function travelerInterestOption(interest: string) {
  return TRAVEL_INTEREST_OPTIONS.find(
    ({ id, label }) =>
      interest === id || interest.localeCompare(label, 'pt-BR', { sensitivity: 'base' }) === 0,
  );
}

export function customTravelerInterests(interests: readonly string[] = []) {
  return interests.filter((interest) => !travelerInterestOption(interest)).join('\n');
}

export function parseTravelerInterests(text: string, previous: readonly string[] = []) {
  const choices = previous.filter((interest) => travelerInterestOption(interest));
  const custom =
    text === customTravelerInterests(previous)
      ? previous.filter((interest) => !travelerInterestOption(interest))
      : text
          .split('\n')
          .map((item) => item.trim())
          .filter(Boolean);
  const interests = [...choices, ...custom];
  return interests.length <= 20 && interests.every((item) => item.length <= 50) ? interests : null;
}
