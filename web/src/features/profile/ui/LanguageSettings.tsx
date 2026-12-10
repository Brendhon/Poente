import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LanguageSelect, LOCALE_NAMES, useChangeLocale, type AppLocale } from '@/shared/i18n';
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui';

export function LanguageSettings() {
  const { t } = useTranslation();
  const changeLocale = useChangeLocale();
  const descriptionId = useId();
  const [failedLocale, setFailedLocale] = useState<AppLocale | null>(null);
  const [savedLocale, setSavedLocale] = useState<AppLocale | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  async function selectLocale(locale: AppLocale) {
    setFailedLocale(null);
    setSavedLocale(null);
    setIsSaving(true);
    try {
      await changeLocale(locale);
      setSavedLocale(locale);
    } catch {
      setFailedLocale(locale);
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Card id="language" className="scroll-mt-20">
      <CardHeader>
        <CardTitle as="h2" className="font-display text-lg font-semibold">
          {t('language.label')}
        </CardTitle>
        <CardDescription id={descriptionId}>{t('language.description')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="max-w-xs">
          <LanguageSelect
            descriptionId={descriptionId}
            disabled={isSaving}
            onChange={(locale) => void selectLocale(locale)}
          />
        </div>
        {savedLocale ? (
          <p role="status" aria-live="polite" className="text-sm text-text-secondary">
            {t('language.saved', { language: LOCALE_NAMES[savedLocale] })}
          </p>
        ) : null}
        {failedLocale ? (
          <div className="space-y-2">
            <p role="alert" className="text-sm text-danger">
              {t('language.saveError')}
            </p>
            <Button variant="secondary" size="sm" onClick={() => void selectLocale(failedLocale)}>
              {t('language.retry')}
            </Button>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
