import type { FieldErrors } from 'react-hook-form';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui';
import type { ProfileFormValues } from '../model/profile-form-schema';
import {
  BirthAndMobilityFields,
  TravelInterestsFields,
  TravelPaceFields,
  type BirthAndMobilityFieldsProps,
} from './ProfilePreferencesFields';

const FIELDS = [
  'birthDate',
  'mobilityAccessibility',
  'mobilityAccessibilityNote',
  'travelInterests',
  'preferredPace',
] as const;

export function getProfileValidationIssues(
  errors: FieldErrors<ProfileFormValues>,
  idPrefix: string,
) {
  return FIELDS.flatMap((name) => {
    const message = errors[name]?.message;
    return message ? [{ id: `${idPrefix}-${name}`, message }] : [];
  });
}

export function ProfilePreferenceSections(
  props: BirthAndMobilityFieldsProps & { activeSection?: 'mobility' | 'preferences' | null },
) {
  const { activeSection, ...fields } = props;
  const { control, errors, idPrefix, disabled } = fields;
  return (
    <>
      <Card
        id="mobility"
        className="scroll-mt-20"
        hidden={activeSection !== undefined && activeSection !== 'mobility'}
      >
        <CardHeader>
          <CardTitle as="h2" className="font-display text-lg font-semibold">
            Dados e mobilidade
          </CardTitle>
        </CardHeader>
        <CardContent>
          <BirthAndMobilityFields {...fields} />
        </CardContent>
      </Card>
      <Card
        id="preferences"
        className="scroll-mt-20"
        hidden={activeSection !== undefined && activeSection !== 'preferences'}
      >
        <CardHeader>
          <CardTitle as="h2" className="font-display text-lg font-semibold">
            Interesses e ritmo
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <TravelInterestsFields
            control={control}
            errors={errors}
            idPrefix={idPrefix}
            disabled={disabled}
          />
          <div className="border-t border-border-subtle pt-6">
            <TravelPaceFields
              control={control}
              errors={errors}
              idPrefix={idPrefix}
              disabled={disabled}
            />
          </div>
        </CardContent>
      </Card>
    </>
  );
}
