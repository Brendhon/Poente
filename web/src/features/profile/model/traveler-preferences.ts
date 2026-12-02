export function parseTravelerInterests(text: string) {
  const interests = text
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  return interests.length <= 20 && interests.every((item) => item.length <= 50) ? interests : null;
}
