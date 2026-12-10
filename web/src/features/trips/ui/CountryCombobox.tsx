import { useTranslation } from 'react-i18next';
import { Search } from 'lucide-react';
import { useEffect, useId, useState, type KeyboardEvent, type Ref } from 'react';
import { Input, cn } from '@/shared/ui';
import type { TripCountryDto } from '../api/trips-api';

interface CountryComboboxProps {
  options: readonly TripCountryDto[];
  countryCode: string;
  query: string | null;
  onQueryChange: (query: string) => void;
  onSelect: (countryCode: string) => void;
  onBlur: () => void;
  inputRef: Ref<HTMLInputElement>;
  disabled: boolean;
}

function normalizeSearch(value: string): string {
  return value.trim().normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

export function CountryCombobox({
  options,
  countryCode,
  query,
  onQueryChange,
  onSelect,
  onBlur,
  inputRef,
  disabled,
}: CountryComboboxProps) {
  const { t } = useTranslation('trips');
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const selectedCountry = options.find((country) => country.code === countryCode);
  const search = normalizeSearch(query ?? '');
  const matches = search
    ? options.filter(
        (country) =>
          country.code.toLowerCase() === search || normalizeSearch(country.name).includes(search),
      )
    : options;
  const expanded = open && !disabled && matches.length > 0;
  const activeCountry = expanded ? matches[activeIndex] : undefined;
  const activeId = activeCountry ? `${listId}-${activeCountry.code}` : undefined;

  useEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView?.({ block: 'nearest' });
  }, [activeId]);

  function closeList() {
    setOpen(false);
    setActiveIndex(-1);
  }

  function chooseCountry(country: TripCountryDto) {
    onSelect(country.code);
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
      const match = activeCountry ?? (matches.length === 1 ? matches[0] : undefined);
      if (match) chooseCountry(match);
    }

    if (event.key === 'Escape' && open) {
      event.preventDefault();
      event.stopPropagation();
      closeList();
    }
  }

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
        spellCheck={false}
        disabled={disabled}
        className="pr-10"
        placeholder={t('form.searchCountry')}
        value={query ?? selectedCountry?.name ?? ''}
        onFocus={(event) => {
          setOpen(true);
          if (selectedCountry && query === null) event.target.select();
        }}
        onClick={() => setOpen(true)}
        onChange={(event) => {
          onQueryChange(event.target.value);
          setActiveIndex(-1);
          setOpen(true);
        }}
        onBlur={() => {
          closeList();
          onBlur();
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
          aria-label={t('form.countries')}
          className="absolute inset-x-0 top-full z-20 mt-1 max-h-56 overflow-y-auto rounded-lg border border-border-strong bg-bg-surface p-1 shadow-lg"
        >
          {matches.map((country, index) => (
            <li
              key={country.code}
              id={`${listId}-${country.code}`}
              role="option"
              aria-selected={activeIndex < 0 ? country.code === countryCode : index === activeIndex}
              className={cn(
                'flex min-h-11 cursor-pointer items-center rounded-md px-3 py-2 text-sm text-text-primary hover:bg-bg-elevated',
                index === activeIndex && 'bg-accent-soft text-accent-text',
              )}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => chooseCountry(country)}
            >
              {country.name}
            </li>
          ))}
        </ul>
      ) : null}
      {open && !disabled && matches.length === 0 ? (
        <p
          role="status"
          className="absolute inset-x-0 top-full z-20 mt-1 rounded-lg border border-border-strong bg-bg-surface px-4 py-3 text-sm text-text-secondary shadow-lg"
        >
          {t('form.noCountries')}
        </p>
      ) : null}
    </div>
  );
}
