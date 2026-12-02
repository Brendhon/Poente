import { useId, type Ref } from 'react';
import { Field, Input, Select, Textarea } from '@/shared/ui';
import type { TravelerAgeGroup, TravelerDetails } from '../api/saved-travelers-api';

export const travelerAgeLabels: Record<TravelerAgeGroup, string> = {
  child: '0 a 12 anos',
  teen: '13 a 17 anos',
  adult: '18 a 59 anos',
  older_adult: '60 anos ou mais',
};

const paceLabels = { relaxed: 'Tranquilo', balanced: 'Equilibrado', intense: 'Intenso' };
const mobilityLabels = {
  limited_walking: 'Caminhadas limitadas',
  wheelchair: 'Cadeira de rodas',
  stroller: 'Carrinho de bebê',
  other: 'Outra necessidade de mobilidade',
};

export function travelerPreferencesText(details: TravelerDetails) {
  return [
    details.ageGroup && travelerAgeLabels[details.ageGroup],
    details.preferredPace && paceLabels[details.preferredPace],
    details.mobilityAccessibility && mobilityLabels[details.mobilityAccessibility],
    details.travelInterests?.join(', '),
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
  interestText,
  onInterestChange,
}: {
  value: TravelerDetails;
  onChange: (value: TravelerDetails) => void;
  disabled?: boolean;
  nameError?: string;
  nameInput?: Ref<HTMLInputElement>;
  autoFocus?: boolean;
  interestText: string;
  onInterestChange: (text: string) => void;
}) {
  const id = useId();
  return (
    <>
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
      <Field htmlFor={`${id}-age`} label="Faixa etária (opcional)">
        <Select
          value={value.ageGroup ?? ''}
          disabled={disabled}
          onChange={(event) =>
            onChange({
              ...value,
              ageGroup: (event.target.value || null) as TravelerDetails['ageGroup'],
            })
          }
        >
          <option value="">Não informada</option>
          {Object.entries(travelerAgeLabels).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </Select>
      </Field>
      <details className="space-y-3">
        <summary className="flex min-h-11 cursor-pointer items-center rounded-lg text-sm font-medium focus-visible:ring-2 focus-visible:ring-accent-text">
          Preferências de viagem (opcional)
        </summary>
        <Field htmlFor={`${id}-pace`} label="Ritmo">
          <Select
            value={value.preferredPace ?? ''}
            disabled={disabled}
            onChange={(event) =>
              onChange({
                ...value,
                preferredPace: (event.target.value || null) as TravelerDetails['preferredPace'],
              })
            }
          >
            <option value="">Não informado</option>
            {Object.entries(paceLabels).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field htmlFor={`${id}-mobility`} label="Mobilidade">
          <Select
            value={value.mobilityAccessibility ?? ''}
            disabled={disabled}
            onChange={(event) =>
              onChange({
                ...value,
                mobilityAccessibility: (event.target.value ||
                  null) as TravelerDetails['mobilityAccessibility'],
              })
            }
          >
            <option value="">Nenhuma necessidade informada</option>
            {Object.entries(mobilityLabels).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          htmlFor={`${id}-interests`}
          label="Interesses"
          hint="Separe os interesses por vírgula."
        >
          <Input
            value={interestText}
            maxLength={1019}
            disabled={disabled}
            onChange={(event) => onInterestChange(event.target.value)}
          />
        </Field>
        <Field htmlFor={`${id}-notes`} label="Outras preferências e necessidades">
          <Textarea
            value={value.notes ?? ''}
            rows={3}
            maxLength={500}
            disabled={disabled}
            onChange={(event) => onChange({ ...value, notes: event.target.value })}
          />
        </Field>
      </details>
    </>
  );
}
