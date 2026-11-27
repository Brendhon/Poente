import { ArrowRight, CheckCircle2, Loader2, MapPin, Search, X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { Badge, Button, Input, cn } from '@/shared/ui';
import type { ActivityPlaceDto, ActivityType } from '../api/activities-api';
import { autocompletePlaces, getPlaceDetails, type PlacePredictionDto } from '../api/places-api';
import { getAutocompletePrimaryTypes } from '../model/activity-categories';
import { getPlacesErrorMessage } from '../model/trip-errors';

export interface PlaceSearchStepProps {
  activityType: ActivityType;
  subType: string;
  selectedPlace: ActivityPlaceDto | null;
  tripCountryName: string;
  onSelectPlace: (place: ActivityPlaceDto) => void;
  onClearPlace: () => void;
  onNext: (draftQuery: string) => void;
  onSkipManual: (draftQuery: string) => void;
  onBack: () => void;
}

function generateSessionToken(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `poente-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function PlaceSearchStep({
  activityType,
  subType,
  selectedPlace,
  tripCountryName,
  onSelectPlace,
  onClearPlace,
  onNext,
  onSkipManual,
  onBack,
}: PlaceSearchStepProps) {
  const searchInputId = useId();
  const [query, setQuery] = useState('');
  const [predictions, setPredictions] = useState<PlacePredictionDto[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [isSearchExpanded, setIsSearchExpanded] = useState(!selectedPlace);

  const sessionTokenRef = useRef<string | null>(null);
  const detailsAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      detailsAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (!isSearchExpanded || trimmed.length < 2) {
      setPredictions([]);
      setIsSearching(false);
      setHasSearched(false);
      setSearchError(null);
      return;
    }

    if (!sessionTokenRef.current) {
      sessionTokenRef.current = generateSessionToken();
    }
    const activeToken = sessionTokenRef.current;
    const controller = new AbortController();

    const timer = window.setTimeout(async () => {
      setIsSearching(true);
      setSearchError(null);
      try {
        const includedPrimaryTypes = getAutocompletePrimaryTypes(activityType, subType);
        const results = await autocompletePlaces(
          {
            input: trimmed,
            ...(includedPrimaryTypes ? { includedPrimaryTypes } : {}),
            sessionToken: activeToken,
          },
          controller.signal,
        );
        if (!controller.signal.aborted) {
          setPredictions(results);
          setHasSearched(true);
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setPredictions([]);
          setHasSearched(true);
          setSearchError(getPlacesErrorMessage(error));
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsSearching(false);
        }
      }
    }, 300);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [activityType, isSearchExpanded, query, subType]);

  async function handleChoosePrediction(prediction: PlacePredictionDto) {
    detailsAbortRef.current?.abort();
    const controller = new AbortController();
    detailsAbortRef.current = controller;

    const activeToken = sessionTokenRef.current ?? generateSessionToken();
    setIsLoadingDetails(true);
    setSearchError(null);

    try {
      const place = await getPlaceDetails(prediction.placeId, activeToken, controller.signal);
      if (controller.signal.aborted) {
        return;
      }
      // Close the autocomplete billing session once Place Details is fetched.
      sessionTokenRef.current = null;
      onSelectPlace(place);
      setIsSearchExpanded(false);
      setQuery('');
      setPredictions([]);
      setHasSearched(false);
    } catch (error) {
      if (!controller.signal.aborted) {
        setSearchError(getPlacesErrorMessage(error));
      }
    } finally {
      if (!controller.signal.aborted) {
        setIsLoadingDetails(false);
      }
    }
  }

  function handleRemovePlace() {
    detailsAbortRef.current?.abort();
    sessionTokenRef.current = null;
    setQuery('');
    setPredictions([]);
    setHasSearched(false);
    setSearchError(null);
    onClearPlace();
    setIsSearchExpanded(true);
  }

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <h2 className="font-display text-lg font-semibold text-text-primary">
          Buscar local (opcional)
        </h2>
        <p className="text-sm leading-relaxed text-text-secondary">
          Pesquise no Google Places para preencher nome, endereço e horários automaticamente, ou
          pule para cadastrar de forma manual.
        </p>
      </div>

      {selectedPlace ? (
        <div className="space-y-3 rounded-xl border border-accent-text/40 bg-accent-soft/40 p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0 space-y-1">
              <Badge variant="accent" size="sm">
                <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>Local selecionado</span>
              </Badge>
              <h3 className="break-words text-base font-semibold text-text-primary">
                {selectedPlace.displayName}
              </h3>
              {selectedPlace.formattedAddress ? (
                <p className="flex items-start gap-1.5 text-xs text-text-secondary">
                  <MapPin
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-text"
                    aria-hidden="true"
                  />
                  <span className="break-words">{selectedPlace.formattedAddress}</span>
                </p>
              ) : null}
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={isLoadingDetails}
                onClick={() => setIsSearchExpanded((prev) => !prev)}
              >
                {isSearchExpanded ? 'Ocultar busca' : 'Trocar local'}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isLoadingDetails}
                leftIcon={<X className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={handleRemovePlace}
              >
                Remover
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {isSearchExpanded ? (
        <div className="space-y-3">
          <div className="space-y-1.5">
            <label htmlFor={searchInputId} className="block text-sm font-medium text-text-primary">
              Pesquisar local em {tripCountryName}
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-secondary"
                aria-hidden="true"
              />
              <Input
                id={searchInputId}
                type="text"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                disabled={isLoadingDetails}
                placeholder="Ex.: Museu do Prado, Hotel Chiado, Aeroporto..."
                className="pl-10 pr-10"
              />
              {isSearching || isLoadingDetails ? (
                <Loader2
                  className="absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-accent-text motion-reduce:animate-none"
                  aria-hidden="true"
                />
              ) : null}
            </div>
            <p className="text-xs text-text-secondary">
              Digite pelo menos 2 caracteres para buscar sugestões.
            </p>
          </div>

          {searchError ? (
            <div
              role="alert"
              className="rounded-lg border border-warning/40 bg-warning-soft px-4 py-3 text-xs font-medium text-warning"
            >
              {searchError}
            </div>
          ) : null}

          {predictions.length > 0 ? (
            <ul
              aria-label="Sugestões de locais"
              className="divide-y divide-border-subtle overflow-hidden rounded-xl border border-border-subtle bg-bg-elevated/60"
            >
              {predictions.map((prediction) => (
                <li key={prediction.placeId}>
                  <button
                    type="button"
                    disabled={isLoadingDetails}
                    onClick={() => {
                      void handleChoosePrediction(prediction);
                    }}
                    className={cn(
                      'flex min-h-11 w-full cursor-pointer items-start justify-between gap-3 px-4 py-3 text-left',
                      'transition-colors duration-150 hover:bg-bg-elevated motion-reduce:transition-none',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-text',
                      'disabled:cursor-not-allowed disabled:opacity-60',
                    )}
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="truncate text-sm font-medium text-text-primary">
                        {prediction.mainText}
                      </p>
                      {prediction.secondaryText ? (
                        <p className="truncate text-xs text-text-secondary">
                          {prediction.secondaryText}
                        </p>
                      ) : null}
                    </div>
                    <span className="shrink-0 text-xs font-medium text-accent-text">
                      Selecionar
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : hasSearched && !isSearching && !searchError ? (
            <div
              role="status"
              className="rounded-xl border border-border-subtle bg-bg-elevated/40 px-4 py-3 text-xs text-text-secondary"
            >
              Nenhum local encontrado para "{query.trim()}". Tente outro termo ou preencha
              manualmente.
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-col-reverse gap-3 border-t border-border-subtle pt-5 sm:flex-row sm:items-center sm:justify-between">
        <Button type="button" variant="secondary" disabled={isLoadingDetails} onClick={onBack}>
          Voltar
        </Button>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
          <Button
            type="button"
            variant={selectedPlace ? 'ghost' : 'secondary'}
            disabled={isLoadingDetails}
            onClick={() => onSkipManual(query.trim())}
          >
            Pular e preencher manualmente
          </Button>

          {selectedPlace ? (
            <Button
              type="button"
              variant="primary"
              disabled={isLoadingDetails}
              rightIcon={<ArrowRight className="h-4 w-4" aria-hidden="true" />}
              onClick={() => onNext(query.trim())}
            >
              Continuar com local
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
