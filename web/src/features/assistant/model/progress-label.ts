import type { TFunction } from 'i18next';

/** What a turn reports before its text streams (SSE `status`). */
export interface AtlasProgress {
  step: string;
  detail?: string;
}

const STEP_KEYS = {
  understanding: 'progress.understanding',
  memory: 'progress.memory',
  thinking: 'progress.thinking',
  trip: 'progress.trip',
  places: 'progress.places',
  web: 'progress.web',
  writing: 'progress.writing',
} as const;

export function progressLabel(
  progress: AtlasProgress | undefined,
  t: TFunction<'assistant'>,
): string {
  if (!progress) return t('progress.waiting');
  const { step, detail } = progress;
  if (detail && (step === 'web' || step === 'places')) {
    return t(step === 'web' ? 'progress.webDetail' : 'progress.placesDetail', { detail });
  }
  return t(
    Object.hasOwn(STEP_KEYS, step) ? STEP_KEYS[step as keyof typeof STEP_KEYS] : 'progress.waiting',
  );
}
