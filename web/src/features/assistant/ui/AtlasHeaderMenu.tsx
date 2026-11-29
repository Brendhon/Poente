import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { Archive, MessageSquarePlus, MoreHorizontal } from 'lucide-react';
import { useState } from 'react';
import { Button, ConfirmDialog } from '@/shared/ui';

const itemClass =
  'flex min-h-11 cursor-pointer select-none items-center gap-2 rounded-md px-3 text-sm text-text-primary outline-none data-disabled:cursor-default data-disabled:opacity-50 data-highlighted:bg-bg-elevated data-highlighted:ring-2 data-highlighted:ring-inset data-highlighted:ring-accent-text';

export interface AtlasHeaderMenuProps {
  canCompact: boolean;
  canRestart: boolean;
  isRestarting: boolean;
  onCompact: () => void;
  onRestart: () => void;
}

export function AtlasHeaderMenu({
  canCompact,
  canRestart,
  isRestarting,
  onCompact,
  onRestart,
}: AtlasHeaderMenuProps) {
  const [confirmRestart, setConfirmRestart] = useState(false);
  return (
    <>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <Button variant="ghost" size="icon" aria-label="Opções da conversa">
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
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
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
