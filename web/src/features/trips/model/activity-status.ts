import type { ActivityStatus } from '../api/activities-api';

export const ACTIVITY_STATUS_LABELS: Record<ActivityStatus, string> = {
  idea: 'Ideia',
  quoted: 'Cotada',
  chosen: 'Escolhida',
  booked: 'Reservada',
};
