import type { ArchivedConversation } from './atlas-types';

const when = new Intl.DateTimeFormat('pt-BR', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

/** When the conversation last changed, e.g. "12 de nov. de 2026, 14:30". */
export function formatArchivedAt(updatedAt: string): string {
  return when.format(new Date(updatedAt));
}

export function archivedMeta(conversation: ArchivedConversation): string {
  const count = conversation.messageCount;
  return `${formatArchivedAt(conversation.updatedAt)} · ${count} ${count === 1 ? 'mensagem' : 'mensagens'}`;
}
