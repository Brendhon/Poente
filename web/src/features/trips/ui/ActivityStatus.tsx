import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { Check, Ellipsis, LoaderCircle } from 'lucide-react';
import { useState } from 'react';
import { Badge, Button, type BadgeVariant } from '@/shared/ui';
import { ACTIVITY_STATUSES, type ActivityDto, type ActivityStatus } from '../api/activities-api';
import { useUpdateActivityStatusMutation } from '../hooks/useActivitiesQueries';
import { ACTIVITY_STATUS_LABELS } from '../model/activity-status';

const STATUS_VARIANTS: Record<ActivityStatus, BadgeVariant> = {
  idea: 'neutral',
  quoted: 'warning',
  chosen: 'info',
  booked: 'success',
};

export function ActivityStatusBadge({ status = 'idea' }: { status?: ActivityStatus }) {
  return (
    <Badge variant={STATUS_VARIANTS[status]} size="sm">
      {ACTIVITY_STATUS_LABELS[status]}
    </Badge>
  );
}

export function ActivityStatusMenu({ activity }: { activity: ActivityDto }) {
  const status = activity.status ?? 'idea';
  const mutation = useUpdateActivityStatusMutation(activity.tripId, activity.id);
  const [open, setOpen] = useState(false);

  return (
    <>
      <DropdownMenu.Root
        modal={false}
        open={open}
        onOpenChange={(next) => {
          if (!next || !mutation.isPending) setOpen(next);
        }}
      >
        <DropdownMenu.Trigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="absolute right-1 top-1"
            aria-disabled={mutation.isPending || undefined}
            aria-busy={mutation.isPending || undefined}
            aria-label={`Ações de ${activity.title}`}
          >
            {mutation.isPending ? (
              <LoaderCircle
                size={20}
                aria-hidden="true"
                className="animate-spin motion-reduce:animate-none"
              />
            ) : (
              <Ellipsis size={20} aria-hidden="true" />
            )}
          </Button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            align="end"
            sideOffset={6}
            collisionPadding={12}
            className="z-30 min-w-44 rounded-xl border border-border-strong bg-bg-surface p-1.5 shadow-xl"
          >
            <DropdownMenu.Label className="px-3 py-2 text-xs text-text-secondary">
              Status da atividade
            </DropdownMenu.Label>
            <DropdownMenu.RadioGroup
              value={status}
              onValueChange={(value) => mutation.mutate(value as ActivityStatus)}
            >
              {ACTIVITY_STATUSES.map((value) => (
                <DropdownMenu.RadioItem
                  key={value}
                  value={value}
                  disabled={value === status}
                  className="flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-lg px-3 text-sm outline-none data-highlighted:bg-bg-elevated data-disabled:cursor-default"
                >
                  {ACTIVITY_STATUS_LABELS[value]}
                  <DropdownMenu.ItemIndicator>
                    <Check size={16} aria-hidden="true" />
                  </DropdownMenu.ItemIndicator>
                </DropdownMenu.RadioItem>
              ))}
            </DropdownMenu.RadioGroup>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
      {mutation.isError && (
        <p className="px-2 pt-1 text-xs text-danger" role="alert">
          Não foi possível alterar o status. Tente novamente.
        </p>
      )}
      {mutation.isSuccess && (
        <p className="sr-only" role="status">
          Status atualizado para {ACTIVITY_STATUS_LABELS[status]}.
        </p>
      )}
    </>
  );
}
