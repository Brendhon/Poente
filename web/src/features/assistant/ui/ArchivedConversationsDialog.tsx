import { useTranslation } from 'react-i18next';
import * as Dialog from '@radix-ui/react-dialog';
import { ChevronRight, X } from 'lucide-react';
import type { RefObject } from 'react';
import { useActiveLocale } from '@/shared/i18n';
import { Button, Skeleton, StateFeedback } from '@/shared/ui';
import { useArchivedConversations } from '../hooks/useAtlasConversation';
import { archivedMeta } from '../model/archived-view';
import { getAtlasErrorKey } from '../model/atlas-errors';
import type { ArchivedConversation } from '../model/atlas-types';

export interface ArchivedConversationsDialogProps {
  tripId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (conversation: ArchivedConversation) => void;
  /** Opened from a menu item that unmounts, so focus goes back to the menu trigger instead. */
  returnFocusTo: RefObject<HTMLButtonElement | null>;
}

/** Archived conversations of the current scope, newest first, each opened read-only. */
export function ArchivedConversationsDialog({
  tripId,
  open,
  onOpenChange,
  onSelect,
  returnFocusTo,
}: ArchivedConversationsDialogProps) {
  const { t } = useTranslation('assistant');
  const locale = useActiveLocale();
  const query = useArchivedConversations(tripId, open);
  // An archive made between page fetches shifts the offsets, so a later page can repeat one.
  const seen = new Set<string>();
  const items = (query.data?.pages.flatMap((page) => page.items) ?? []).filter(
    (conversation) => !seen.has(conversation.id) && seen.add(conversation.id),
  );
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/60 backdrop-blur-[2px]" />
        <Dialog.Content
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            returnFocusTo.current?.focus();
          }}
          className="fixed left-1/2 top-1/2 z-40 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-border-strong bg-bg-surface p-6 shadow-2xl focus:outline-none"
        >
          <div className="flex items-start justify-between gap-4">
            <Dialog.Title className="font-display text-lg font-semibold text-text-primary">
              {t('archive.title')}
            </Dialog.Title>
            <Dialog.Close asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label={t('controls.close')}
                className="-mr-2 -mt-2 text-text-secondary hover:text-text-primary"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </Button>
            </Dialog.Close>
          </div>
          <Dialog.Description className="mt-2 text-sm leading-relaxed text-text-secondary">
            {t('archive.description')}
          </Dialog.Description>

          {query.isPending ? (
            <div className="mt-4 space-y-2" role="status" aria-label={t('archive.loading')}>
              <Skeleton className="h-16 w-full rounded-xl" />
              <Skeleton className="h-16 w-full rounded-xl" />
            </div>
          ) : query.isError ? (
            <StateFeedback
              variant="error"
              className="mt-4"
              title={t('archive.loadError')}
              description={t(getAtlasErrorKey(query.error))}
              actionLabel={t('controls.retry')}
              onAction={() => void query.refetch()}
            />
          ) : items.length === 0 ? (
            <StateFeedback
              variant="empty"
              className="mt-4"
              title={t('archive.empty')}
              description={t('archive.emptyDescription')}
            />
          ) : (
            <>
              <ul className="mt-4 space-y-2">
                {items.map((conversation) => (
                  <li key={conversation.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onOpenChange(false);
                        onSelect(conversation);
                      }}
                      className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-xl border border-border-subtle px-4 py-3 text-left text-sm transition-colors hover:bg-bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-text"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-2 break-words text-text-primary">
                          {conversation.preview}
                        </span>
                        <span className="mt-1 block text-xs text-text-secondary">
                          {archivedMeta(conversation, t, locale)}
                        </span>
                      </span>
                      <ChevronRight
                        className="h-4 w-4 shrink-0 text-text-secondary"
                        aria-hidden="true"
                      />
                    </button>
                  </li>
                ))}
              </ul>
              {query.hasNextPage ? (
                <div className="mt-3 flex justify-center">
                  <Button
                    variant="ghost"
                    size="sm"
                    isLoading={query.isFetchingNextPage}
                    onClick={() => void query.fetchNextPage()}
                  >
                    {t('archive.loadMore')}
                  </Button>
                </div>
              ) : null}
            </>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
