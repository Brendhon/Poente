import { useTranslation } from 'react-i18next';
import { ChoiceMenu } from '@/shared/ui';
import { isAppLocale, LOCALE_NAMES, SUPPORTED_LOCALES, type AppLocale } from './locales';

const LOCALE_OPTIONS = SUPPORTED_LOCALES.map((locale) => ({
  value: locale,
  label: LOCALE_NAMES[locale],
}));

interface LanguageSelectProps {
  descriptionId?: string;
  disabled?: boolean;
  onChange: (locale: AppLocale) => void;
}

export function LanguageSelect({ descriptionId, disabled, onChange }: LanguageSelectProps) {
  const { t, i18n } = useTranslation();

  return (
    <ChoiceMenu
      label={t('language.label')}
      descriptionId={descriptionId}
      options={LOCALE_OPTIONS}
      value={i18n.resolvedLanguage}
      disabled={disabled}
      onChange={(value) => {
        if (isAppLocale(value)) onChange(value);
      }}
    />
  );
}
