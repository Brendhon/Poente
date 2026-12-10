import { useTranslation } from 'react-i18next';
import { ArrowUp, Crosshair, X } from 'lucide-react';
import { useState, type FormEvent, type KeyboardEvent } from 'react';
import { useMediaQuery } from '@/shared/hooks/useMediaQuery';
import { Button } from '@/shared/ui';
import type { AtlasMode } from '../model/atlas-types';
import { AtlasModePicker } from './AtlasModePicker';

export interface AtlasComposerProps {
  disabled: boolean;
  placeholder: string;
  focusLabel?: string;
  onClearFocus?: () => void;
  onSend: (text: string) => void;
  /** Shown only when the server can run the deep mode. */
  modePicker?: { mode: AtlasMode; onChange: (mode: AtlasMode) => void };
}

export const MAX_MESSAGE_LENGTH = 4000;

export function AtlasComposer({
  disabled,
  placeholder,
  focusLabel,
  onClearFocus,
  onSend,
  modePicker,
}: AtlasComposerProps) {
  const { t } = useTranslation('assistant');
  const [text, setText] = useState('');
  const coarsePointer = useMediaQuery('(pointer: coarse)');
  const trimmed = text.trim();

  function submit(event?: FormEvent) {
    event?.preventDefault();
    if (!trimmed || disabled) return;
    onSend(trimmed);
    setText('');
  }

  function handleKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (
      event.key === 'Enter' &&
      !coarsePointer &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      submit();
    }
  }

  return (
    <form onSubmit={submit} className="space-y-2">
      {focusLabel ? (
        <div className="flex">
          <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-accent-text/40 bg-accent-soft py-1 pl-3 pr-1 text-xs font-medium text-accent-text">
            <Crosshair className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{focusLabel}</span>
            <button
              type="button"
              onClick={onClearFocus}
              aria-label={t('chat.removeFocus', { focus: focusLabel })}
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full hover:bg-accent-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-text"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </span>
        </div>
      ) : null}
      <div className="flex items-end gap-2 rounded-xl border border-border-strong bg-bg-elevated p-2 focus-within:border-accent-text/60">
        <label htmlFor="atlas-message" className="sr-only">
          {t('chat.messageLabel')}
        </label>
        <textarea
          id="atlas-message"
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={handleKey}
          enterKeyHint="enter"
          rows={1}
          maxLength={MAX_MESSAGE_LENGTH}
          placeholder={placeholder}
          className="max-h-40 min-h-11 flex-1 resize-none bg-transparent px-2 py-2.5 text-sm leading-relaxed text-text-primary [field-sizing:content] placeholder:text-text-secondary focus:outline-none"
        />
        <Button
          type="submit"
          size="icon"
          aria-label={t('chat.sendMessage')}
          disabled={disabled || !trimmed}
          className="rounded-lg"
        >
          <ArrowUp className="h-5 w-5" aria-hidden="true" />
        </Button>
      </div>
      {modePicker ? (
        <AtlasModePicker
          mode={modePicker.mode}
          disabled={disabled}
          onChange={modePicker.onChange}
        />
      ) : null}
    </form>
  );
}
