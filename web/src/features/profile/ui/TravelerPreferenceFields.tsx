import { Baby, Backpack, CircleHelp, HeartHandshake, UserRound } from 'lucide-react';
import { useId, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { getActiveLocale, i18next, type AppLocale } from '@/shared/i18n';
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
import type { TravelerDetails } from '../api/saved-travelers-api';
import { getProfileOptions } from '../model/profile-options';
import { travelerInterestOption } from '../model/traveler-preferences';
import {
  MobilityChoices,
  PreferenceRadioCards,
  TravelInterestChoices,
  TravelPaceChoices,
} from './ProfilePreferencesFields';

const AGE_ICONS = {
  none: CircleHelp,
  child: Baby,
  teen: Backpack,
  adult: UserRound,
  older_adult: HeartHandshake,
};

const TRAVELER_SECTIONS = ['basics', 'mobility', 'preferences'] as const;

export type TravelerPreferenceSection = (typeof TRAVELER_SECTIONS)[number];

export function travelerPreferencesText(
  details: TravelerDetails,
  locale: AppLocale = getActiveLocale(),
) {
  const { age, pace, mobility, interests } = getProfileOptions(
    i18next.getFixedT(locale, 'profile'),
  );
  return [
    age.find(({ value }) => value === details.ageGroup)?.label,
    pace.find(({ value }) => value === details.preferredPace)?.label,
    mobility.find(({ value }) => value === details.mobilityAccessibility)?.label,
    details.travelInterests
      ?.map((interest) => {
        const id = travelerInterestOption(interest, locale)?.id;
        return interests.find((option) => option.id === id)?.label ?? interest;
      })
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
  const { t } = useTranslation('profile');
  const id = useId();
  const sections = TRAVELER_SECTIONS.map((value) => ({
    value,
    label: value === 'preferences' ? t('sections.preferences') : t(`traveler.${value}`),
  }));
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
        <Field htmlFor={`${id}-name`} label={t('traveler.name')} required error={nameError}>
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
          <legend className="text-sm font-medium text-text-primary">
            {t('traveler.ageOptional')}
          </legend>
          <PreferenceRadioCards
            label={t('traveler.age')}
            options={getProfileOptions(t).age}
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
        <Field htmlFor={`${id}-notes`} label={t('traveler.notes')} hint={t('traveler.notesHint')}>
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
          <legend className="text-sm font-medium text-text-primary">{t('fields.interests')}</legend>
          <TravelInterestChoices values={selected} disabled={disabled} onToggle={toggleInterest} />
        </fieldset>
        <Field
          htmlFor={`${id}-interests`}
          label={t('traveler.otherInterests')}
          hint={t('traveler.interestsHint')}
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
              label={t('traveler.section')}
              options={sections}
              value={section}
              disabled={disabled}
              onChange={(value) => {
                const selectedSection = TRAVELER_SECTIONS.find((item) => item === value);
                if (selectedSection) onSectionChange(selectedSection);
              }}
            />
          </div>
          <SectionNav
            label={t('traveler.sections')}
            options={sections}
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
                {sections.find((item) => item.value === section)?.label}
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
