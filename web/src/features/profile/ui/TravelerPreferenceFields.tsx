import { Baby, Backpack, CircleHelp, HeartHandshake, UserRound } from 'lucide-react';
import { useId, type Ref } from 'react';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ChoiceMenu,
  cn,
  Field,
  Input,
  SectionNav,
  Textarea,
} from '@/shared/ui';
import type { TravelerAgeGroup, TravelerDetails } from '../api/saved-travelers-api';
import { travelerInterestOption } from '../model/traveler-preferences';
import { MOBILITY_ACCESSIBILITY_OPTIONS, TRAVEL_PACE_OPTIONS } from '../model/profile-options';
import {
  MobilityChoices,
  PreferenceRadioCards,
  TravelInterestChoices,
  TravelPaceChoices,
} from './ProfilePreferencesFields';

const AGE_OPTIONS = [
  { value: 'none', label: 'Não informada' },
  { value: 'child', label: '0 a 12 anos' },
  { value: 'teen', label: '13 a 17 anos' },
  { value: 'adult', label: '18 a 59 anos' },
  { value: 'older_adult', label: '60 anos ou mais' },
] as const satisfies readonly { value: TravelerAgeGroup | 'none'; label: string }[];

const AGE_ICONS = {
  none: CircleHelp,
  child: Baby,
  teen: Backpack,
  adult: UserRound,
  older_adult: HeartHandshake,
};

const TRAVELER_SECTIONS = [
  { value: 'basics', label: 'Dados básicos' },
  { value: 'mobility', label: 'Mobilidade' },
  { value: 'preferences', label: 'Interesses e ritmo' },
] as const;

export type TravelerPreferenceSection = (typeof TRAVELER_SECTIONS)[number]['value'];

export function travelerPreferencesText(details: TravelerDetails) {
  return [
    AGE_OPTIONS.find(({ value }) => value === details.ageGroup)?.label,
    TRAVEL_PACE_OPTIONS.find(({ value }) => value === details.preferredPace)?.label,
    MOBILITY_ACCESSIBILITY_OPTIONS.find(({ value }) => value === details.mobilityAccessibility)
      ?.label,
    details.travelInterests
      ?.map((interest) => travelerInterestOption(interest)?.label ?? interest)
      .join(', '),
    details.notes,
  ]
    .filter(Boolean)
    .join(' · ');
}

export function TravelerPreferenceFields({
  value,
  onChange,
  disabled,
  nameError,
  nameInput,
  autoFocus,
  section,
  onSectionChange,
  interestText,
  onInterestChange,
  framed,
}: {
  value: TravelerDetails;
  onChange: (value: TravelerDetails) => void;
  disabled?: boolean;
  nameError?: string;
  nameInput?: Ref<HTMLInputElement>;
  autoFocus?: boolean;
  section: TravelerPreferenceSection;
  onSectionChange: (section: TravelerPreferenceSection) => void;
  interestText: string;
  onInterestChange: (text: string) => void;
  /** Page layout: the section nav and the active section each get their own card surface. */
  framed?: boolean;
}) {
  const id = useId();
  const interests = value.travelInterests ?? [];
  const selected = interests.flatMap((interest) => travelerInterestOption(interest)?.id ?? []);

  function toggleInterest(optionId: string) {
    const next = selected.includes(optionId)
      ? interests.filter((interest) => travelerInterestOption(interest)?.id !== optionId)
      : [...interests, optionId];
    onChange({ ...value, travelInterests: next });
  }
  const panels = (
    <>
      <div hidden={section !== 'basics'} className="space-y-5">
        <Field htmlFor={`${id}-name`} label="Nome ou apelido" required error={nameError}>
          <Input
            ref={nameInput}
            autoFocus={autoFocus}
            value={value.name}
            maxLength={100}
            disabled={disabled}
            onChange={(event) => onChange({ ...value, name: event.target.value })}
          />
        </Field>
        <fieldset className="space-y-3">
          <legend className="text-sm font-medium text-text-primary">Faixa etária (opcional)</legend>
          <PreferenceRadioCards
            label="Faixa etária"
            options={AGE_OPTIONS}
            icons={AGE_ICONS}
            value={value.ageGroup ?? 'none'}
            disabled={disabled}
            onChange={(ageGroup) =>
              onChange({ ...value, ageGroup: ageGroup === 'none' ? null : ageGroup })
            }
          />
        </fieldset>
      </div>

      <div hidden={section !== 'mobility'} className="space-y-5">
        <MobilityChoices
          value={value.mobilityAccessibility ?? 'none'}
          optional
          disabled={disabled}
          onChange={(mobility) =>
            onChange({ ...value, mobilityAccessibility: mobility === 'none' ? null : mobility })
          }
        />
        <Field
          htmlFor={`${id}-notes`}
          label="Observações (opcional)"
          hint="Inclua detalhes de mobilidade ou outras necessidades da pessoa."
        >
          <Textarea
            value={value.notes ?? ''}
            rows={3}
            maxLength={500}
            disabled={disabled}
            onChange={(event) => onChange({ ...value, notes: event.target.value })}
          />
        </Field>
      </div>

      <div hidden={section !== 'preferences'} className="space-y-5">
        <fieldset className="space-y-3">
          <legend className="text-sm font-medium text-text-primary">
            Interesses e estilo de viagem
          </legend>
          <TravelInterestChoices values={selected} disabled={disabled} onToggle={toggleInterest} />
        </fieldset>
        <Field
          htmlFor={`${id}-interests`}
          label="Outros interesses (opcional)"
          hint="Escreva um interesse por linha."
        >
          <Textarea
            value={interestText}
            rows={2}
            maxLength={1019}
            disabled={disabled}
            onChange={(event) => onInterestChange(event.target.value)}
          />
        </Field>
        <TravelPaceChoices
          value={value.preferredPace ?? ''}
          disabled={disabled}
          onChange={(pace) => onChange({ ...value, preferredPace: pace || null })}
        />
      </div>
    </>
  );

  return (
    <div className="@container">
      <div className="grid min-w-0 gap-4 @xl:grid-cols-[12rem_minmax(0,1fr)]">
        <div
          className={cn(
            'sticky top-[var(--traveler-nav-top,5rem)] z-[1] self-start',
            framed ? 'bg-bg-canvas py-1 @xl:bg-transparent @xl:py-0' : 'bg-bg-surface',
          )}
        >
          <div className="@xl:hidden">
            <ChoiceMenu
              label="Seção do viajante"
              options={TRAVELER_SECTIONS}
              value={section}
              disabled={disabled}
              onChange={(value) => {
                const selectedSection = TRAVELER_SECTIONS.find((item) => item.value === value);
                if (selectedSection) onSectionChange(selectedSection.value);
              }}
            />
          </div>
          <SectionNav
            label="Seções do viajante"
            options={TRAVELER_SECTIONS}
            value={section}
            disabled={disabled}
            onChange={onSectionChange}
            className={cn('hidden @xl:block', !framed && 'border-0 bg-transparent p-0')}
          />
        </div>

        {framed ? (
          <Card className="min-w-0">
            <CardHeader>
              <CardTitle as="h2" className="font-display text-lg font-semibold">
                {TRAVELER_SECTIONS.find((item) => item.value === section)?.label}
              </CardTitle>
            </CardHeader>
            <CardContent>{panels}</CardContent>
          </Card>
        ) : (
          <div className="min-w-0">{panels}</div>
        )}
      </div>
    </div>
  );
}
