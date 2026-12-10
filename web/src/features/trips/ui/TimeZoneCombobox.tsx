import { useTranslation } from 'react-i18next';
import { Search } from 'lucide-react';
import { useEffect, useId, useMemo, useState, type KeyboardEvent, type Ref } from 'react';
import { Input, cn } from '@/shared/ui';
import { filterTimeZoneOptions, type TimeZoneOption } from '../model/time-zones';

interface TimeZoneComboboxProps {
  options: readonly TimeZoneOption[];
  countryZoneIds?: readonly string[];
  countryName?: string;
  value: string;
  query: string | null;
  onQueryChange: (query: string) => void;
  onSelect: (zoneId: string) => void;
  onBlur?: () => void;
  inputRef?: Ref<HTMLInputElement>;
  disabled?: boolean;
}

export function TimeZoneCombobox({
  options,
  countryZoneIds,
  countryName,
  value,
  query,
  onQueryChange,
  onSelect,
  onBlur,
  inputRef,
  disabled = false,
}: TimeZoneComboboxProps) {
  const { t } = useTranslation('trips');
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const selectedOption = options.find((option) => option.id === value);
  const matches = useMemo(
    () => filterTimeZoneOptions(options, query ?? '', countryZoneIds),
    [options, query, countryZoneIds],
  );

  const countrySet = useMemo(() => new Set(countryZoneIds ?? []), [countryZoneIds]);
  const countryMatches = useMemo(
    () => (countrySet.size > 0 ? matches.filter((option) => countrySet.has(option.id)) : []),
    [matches, countrySet],
  );
  const otherMatches = useMemo(
    () => (countrySet.size > 0 ? matches.filter((option) => !countrySet.has(option.id)) : matches),
    [matches, countrySet],
  );

  const expanded = open && !disabled && matches.length > 0;
  const activeOption = expanded ? matches[activeIndex] : undefined;
  const activeId = activeOption ? `${listId}-${activeIndex}` : undefined;

  useEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView?.({ block: 'nearest' });
  }, [activeId]);

  function closeList() {
    setOpen(false);
    setActiveIndex(-1);
  }

  function chooseOption(option: TimeZoneOption) {
    onSelect(option.id);
    closeList();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!matches.length) return;
      event.preventDefault();
      setOpen(true);
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActiveIndex((index) => {
        if (!expanded || index < 0) return step === 1 ? 0 : matches.length - 1;
        return Math.max(0, Math.min(matches.length - 1, index + step));
      });
    }

    if (event.key === 'Enter' && open) {
      event.preventDefault();
      const match = activeOption ?? (matches.length === 1 ? matches[0] : undefined);
      if (match) chooseOption(match);
    }

    if (event.key === 'Escape' && open) {
      event.preventDefault();
      event.stopPropagation();
      closeList();
    }
  }

  function renderOption(option: TimeZoneOption, index: number) {
    const isHighlighted = index === activeIndex;
    const isSelected = activeIndex < 0 ? option.id === value : isHighlighted;
    return (
      <li
        key={option.id}
        id={`${listId}-${index}`}
        role="option"
        aria-selected={isSelected}
        className={cn(
          'flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-md px-3 py-2 text-sm text-text-primary hover:bg-bg-elevated',
          isHighlighted && 'bg-accent-soft text-accent-text',
        )}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => chooseOption(option)}
      >
        <div className="min-w-0">
          <p className="truncate font-medium">
            {option.city} — {option.regionName}
          </p>
          <p className="truncate text-xs text-text-secondary">{option.id}</p>
        </div>
        <span className="shrink-0 font-mono text-xs tabular-nums text-text-secondary">
          {option.offsetLabel}
        </span>
      </li>
    );
  }

  const showSectionHeaders = countryMatches.length > 0 && otherMatches.length > 0;

  return (
    <div className="relative">
      <Input
        ref={inputRef}
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-controls={expanded ? listId : undefined}
        aria-expanded={expanded}
        aria-activedescendant={activeId}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={100}
        disabled={disabled}
        className="pr-10"
        placeholder={t('calendar.searchZone')}
        value={query ?? selectedOption?.displayLabel ?? value}
        onFocus={(event) => {
          setOpen(true);
          if (selectedOption && query === null) event.target.select();
        }}
        onClick={() => setOpen(true)}
        onChange={(event) => {
          onQueryChange(event.target.value);
          setActiveIndex(-1);
          setOpen(true);
        }}
        onBlur={() => {
          closeList();
          onBlur?.();
        }}
        onKeyDown={handleKeyDown}
      />
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute top-3.5 right-3.5 h-4 w-4 text-text-secondary"
      />
      {expanded ? (
        <ul
          id={listId}
          role="listbox"
          aria-label={t('calendar.zones')}
          className="absolute inset-x-0 top-full z-20 mt-1 max-h-64 overflow-y-auto rounded-lg border border-border-strong bg-bg-surface p-1 shadow-lg"
        >
          {showSectionHeaders ? (
            <li
              role="presentation"
              className="px-3 pt-2 pb-1 text-xs font-medium text-text-secondary"
            >
              {countryName
                ? t('calendar.zonesForCountry', { country: countryName })
                : t('calendar.destinationZones')}
            </li>
          ) : null}
          {countryMatches.map((option, idx) => renderOption(option, idx))}
          {showSectionHeaders ? (
            <li
              role="presentation"
              className="mt-1 border-t border-border-subtle px-3 pt-2 pb-1 text-xs font-medium text-text-secondary"
            >
              {t('calendar.allZones')}
            </li>
          ) : null}
          {otherMatches.map((option, idx) => renderOption(option, countryMatches.length + idx))}
        </ul>
      ) : null}
      {open && !disabled && matches.length === 0 ? (
        <p
          role="status"
          className="absolute inset-x-0 top-full z-20 mt-1 rounded-lg border border-border-strong bg-bg-surface px-4 py-3 text-sm text-text-secondary shadow-lg"
        >
          {t('calendar.noZones')}
        </p>
      ) : null}
    </div>
  );
}
