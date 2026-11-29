import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { Archive, Info, MessageSquarePlus, MoreHorizontal } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button, ConfirmDialog } from '@/shared/ui';
import { ConversationDetailsDialog } from './ConversationDetailsDialog';

const itemClass =
  'flex min-h-11 cursor-pointer select-none items-center gap-2 rounded-md px-3 text-sm text-text-primary outline-none data-disabled:cursor-default data-disabled:opacity-50 data-highlighted:bg-bg-elevated data-highlighted:ring-2 data-highlighted:ring-inset data-highlighted:ring-accent-text';

export interface AtlasHeaderMenuProps {
  /** Null before the first message: there is nothing to detail yet. */
  conversationId: string | null;
  canCompact: boolean;
  canRestart: boolean;
  isRestarting: boolean;
  onCompact: () => void;
  onRestart: () => void;
}

export function AtlasHeaderMenu({
  conversationId,
  canCompact,
  canRestart,
  isRestarting,
  onCompact,
  onRestart,
}: AtlasHeaderMenuProps) {
  const [confirmRestart, setConfirmRestart] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  return (
    <>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <Button ref={triggerRef} variant="ghost" size="icon" aria-label="Opções da conversa">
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
              Compactar conversa
            </DropdownMenu.Item>
            <DropdownMenu.Item
              className={itemClass}
              disabled={!canRestart}
              onSelect={() => setConfirmRestart(true)}
            >
              <MessageSquarePlus className="h-4 w-4 shrink-0" aria-hidden="true" />
              Nova conversa
            </DropdownMenu.Item>
            <DropdownMenu.Item
              className={itemClass}
              disabled={!conversationId}
              onSelect={() => setDetailsOpen(true)}
            >
              <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
              Detalhes da conversa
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
      <ConfirmDialog
        open={confirmRestart}
        onOpenChange={setConfirmRestart}
        variant="primary"
        title="Começar uma nova conversa?"
        description="A conversa atual fica arquivada e o Atlas recomeça sem o histórico dela. Seus dados de viagem continuam como estão."
        confirmLabel="Nova conversa"
        isConfirming={isRestarting}
        onConfirm={() => {
          onRestart();
          setConfirmRestart(false);
        }}
      />
    </>
  );
}
