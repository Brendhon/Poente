import { useTranslation } from 'react-i18next';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { Archive, History, Info, MessageSquarePlus, MoreHorizontal } from 'lucide-react';
import { useState, type RefObject } from 'react';
import { Button, ConfirmDialog } from '@/shared/ui';
import type { ArchivedConversation } from '../model/atlas-types';
import { ArchivedConversationsDialog } from './ArchivedConversationsDialog';
import { ConversationDetailsDialog } from './ConversationDetailsDialog';

const itemClass =
  'flex min-h-11 cursor-pointer select-none items-center gap-2 rounded-md px-3 text-sm text-text-primary outline-none data-disabled:cursor-default data-disabled:opacity-50 data-highlighted:bg-bg-elevated data-highlighted:ring-2 data-highlighted:ring-inset data-highlighted:ring-accent-text';

export interface AtlasHeaderMenuProps {
  /** Scope of the archived conversations: the open trip, or null for the Dashboard. */
  tripId: string | null;
  /** The menu trigger, where focus returns when the archived view closes. */
  triggerRef: RefObject<HTMLButtonElement | null>;
  /** Null before the first message: there is nothing to detail yet. */
  conversationId: string | null;
  canCompact: boolean;
  canRestart: boolean;
  isRestarting: boolean;
  onCompact: () => void;
  onRestart: () => void;
  onOpenArchived: (conversation: ArchivedConversation) => void;
}

export function AtlasHeaderMenu({
  tripId,
  triggerRef,
  conversationId,
  canCompact,
  canRestart,
  isRestarting,
  onCompact,
  onRestart,
  onOpenArchived,
}: AtlasHeaderMenuProps) {
  const { t } = useTranslation('assistant');
  const [confirmRestart, setConfirmRestart] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [archivedOpen, setArchivedOpen] = useState(false);
  return (
    <>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <Button ref={triggerRef} variant="ghost" size="icon" aria-label={t('controls.menu')}>
            <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
          </Button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            align="end"
            sideOffset={6}
            collisionPadding={8}
            className="z-40 w-60 rounded-lg border border-border-subtle bg-bg-surface p-1 shadow-lg"
          >
            <DropdownMenu.Item className={itemClass} disabled={!canCompact} onSelect={onCompact}>
              <Archive className="h-4 w-4 shrink-0" aria-hidden="true" />
              {t('controls.compact')}
            </DropdownMenu.Item>
            <DropdownMenu.Item
              className={itemClass}
              disabled={!canRestart}
              onSelect={() => setConfirmRestart(true)}
            >
              <MessageSquarePlus className="h-4 w-4 shrink-0" aria-hidden="true" />
              {t('controls.restart')}
            </DropdownMenu.Item>
            <DropdownMenu.Item
              className={itemClass}
              disabled={!conversationId}
              onSelect={() => setDetailsOpen(true)}
            >
              <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
              {t('usage.title')}
            </DropdownMenu.Item>
            <DropdownMenu.Item className={itemClass} onSelect={() => setArchivedOpen(true)}>
              <History className="h-4 w-4 shrink-0" aria-hidden="true" />
              {t('archive.title')}
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
      {conversationId ? (
        <ConversationDetailsDialog
          conversationId={conversationId}
          open={detailsOpen}
          onOpenChange={setDetailsOpen}
          returnFocusTo={triggerRef}
        />
      ) : null}
      <ArchivedConversationsDialog
        tripId={tripId}
        open={archivedOpen}
        onOpenChange={setArchivedOpen}
        onSelect={onOpenArchived}
        returnFocusTo={triggerRef}
      />
      <ConfirmDialog
        open={confirmRestart}
        onOpenChange={setConfirmRestart}
        variant="primary"
        title={t('controls.restartTitle')}
        description={t('controls.restartDescription')}
        confirmLabel={t('controls.restart')}
        cancelLabel={t('controls.cancel')}
        isConfirming={isRestarting}
        onConfirm={() => {
          onRestart();
          setConfirmRestart(false);
        }}
      />
    </>
  );
}
