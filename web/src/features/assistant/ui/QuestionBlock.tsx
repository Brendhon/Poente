import { useTranslation } from 'react-i18next';
import { Check, Send } from 'lucide-react';
import { useState } from 'react';
import { useActiveLocale } from '@/shared/i18n';
import { Button, cn } from '@/shared/ui';
import type { AtlasDraft } from '../hooks/useAtlasSend';
import type { QuestionBlock as QuestionBlockData } from '../model/atlas-types';
import { readableDates } from '../model/proposal-view';

export interface QuestionBlockProps {
  block: QuestionBlockData;
  turnId: number;
  interactive: boolean;
  onAnswer: (draft: AtlasDraft) => void;
}

const chipClass =
  'inline-flex min-h-11 items-center gap-1.5 rounded-full border px-4 text-sm transition-colors duration-150 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-text focus-visible:ring-offset-2 focus-visible:ring-offset-bg-canvas sm:min-h-9';

export function QuestionBlock({ block, turnId, interactive, onAnswer }: QuestionBlockProps) {
  const { t } = useTranslation('assistant');
  const locale = useActiveLocale();
  const [picked, setPicked] = useState<string[]>([]);
  const multi = block.mode === 'multi';

  function answer(ids: string[]) {
    const labels = ids.map((id) => block.choices.find((choice) => choice.id === id)?.label ?? id);
    onAnswer({ choice: { turnId, ids, labels } });
  }

  return (
    <div className="space-y-3">
      {block.text ? <p className="text-sm font-medium text-text-primary">{block.text}</p> : null}
      {block.choices.length > 0 ? (
        <div
          role="group"
          aria-label={multi ? t('options.chooseMany') : t('options.chooseOne')}
          className="flex flex-wrap gap-2"
        >
          {block.choices.map((choice) => {
            const isPicked = picked.includes(choice.id);
            return (
              <button
                key={choice.id}
                type="button"
                disabled={!interactive}
                aria-pressed={multi ? isPicked : undefined}
                onClick={() => {
                  if (!multi) {
                    answer([choice.id]);
                    return;
                  }
                  setPicked((current) =>
                    current.includes(choice.id)
                      ? current.filter((id) => id !== choice.id)
                      : [...current, choice.id],
                  );
                }}
                className={cn(
                  chipClass,
                  isPicked
                    ? 'border-accent-text bg-accent-soft text-accent-text'
                    : 'border-border-strong bg-bg-elevated text-text-primary hover:border-text-secondary/60',
                  'disabled:cursor-default disabled:opacity-60',
                )}
              >
                {isPicked ? <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> : null}
                {readableDates(choice.label, locale)}
              </button>
            );
          })}
        </div>
      ) : null}
      {interactive && multi ? (
        <Button
          size="sm"
          disabled={picked.length === 0}
          leftIcon={<Send className="h-3.5 w-3.5" aria-hidden="true" />}
          onClick={() => answer(picked)}
        >
          {picked.length > 0
            ? t('options.sendSelected', { count: picked.length })
            : t('options.send')}
        </Button>
      ) : null}
    </div>
  );
}
