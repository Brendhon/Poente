import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useActiveLocale } from '@/shared/i18n';
import { Button, Skeleton } from '@/shared/ui';
import { loadGoogleIdentityScript } from '../model/google-identity';

export interface GoogleSignInButtonProps {
  clientId: string;
  disabled?: boolean;
  nonce?: string;
  onCredential: (idToken: string) => void;
}

type ScriptStatus = 'loading' | 'ready' | 'error';

export function GoogleSignInButton({
  clientId,
  disabled = false,
  nonce,
  onCredential,
}: GoogleSignInButtonProps) {
  const { t } = useTranslation(['auth', 'common']);
  const locale = useActiveLocale();
  const buttonTitle = t('google.buttonTitle');
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const onCredentialRef = useRef(onCredential);
  const initializedRef = useRef<{ clientId: string; nonce?: string } | null>(null);
  const [scriptStatus, setScriptStatus] = useState<ScriptStatus>('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    onCredentialRef.current = onCredential;
  }, [onCredential]);

  useEffect(() => {
    let active = true;
    setScriptStatus('loading');

    loadGoogleIdentityScript()
      .then((googleId) => {
        if (!active || !containerRef.current) {
          return;
        }

        const container = containerRef.current;
        container.innerHTML = '';

        const initialized = initializedRef.current;
        if (initialized?.clientId !== clientId || initialized.nonce !== nonce) {
          const settings = { clientId, nonce };
          googleId.initialize({
            client_id: clientId,
            ux_mode: 'popup',
            ...(nonce ? { nonce, auto_select: false } : {}),
            callback: (response) => {
              if (
                initializedRef.current === settings &&
                containerRef.current &&
                response.credential
              ) {
                onCredentialRef.current(response.credential);
              }
            },
          });
          initializedRef.current = settings;
        }

        // GIS renderButton requires an integer pixel width; measure the full-width wrapper, capped at 320px.
        const availableWidth = wrapperRef.current?.clientWidth ?? 0;
        const width = Math.max(220, Math.min(320, Math.floor(availableWidth) || 280));
        googleId.renderButton(container, {
          type: 'standard',
          theme: 'filled_black',
          size: 'large',
          text: 'signin_with',
          shape: 'pill',
          logo_alignment: 'left',
          locale,
          width,
        });
        container.querySelector('iframe')?.setAttribute('title', buttonTitle);

        setScriptStatus('ready');
      })
      .catch(() => {
        if (active) {
          setScriptStatus('error');
        }
      });

    return () => {
      active = false;
    };
  }, [clientId, nonce, attempt, locale, buttonTitle]);

  if (scriptStatus === 'error') {
    return (
      <div
        role="alert"
        className="flex flex-col items-center gap-3 rounded-xl border border-danger/30 bg-danger-soft p-4 text-center"
      >
        <p className="text-sm text-text-primary">{t('google.loadError')}</p>
        <Button variant="secondary" size="sm" onClick={() => setAttempt((current) => current + 1)}>
          {t('common:actions.retry')}
        </Button>
      </div>
    );
  }

  const isInert = disabled || scriptStatus !== 'ready';

  return (
    <div
      ref={wrapperRef}
      className="relative flex min-h-11 w-full flex-col items-center justify-center"
    >
      {scriptStatus === 'loading' && (
        <Skeleton
          aria-label={t('google.loading')}
          className="h-11 w-full max-w-[320px] rounded-full"
        />
      )}
      {/* color-scheme: light prevents Chromium from painting an opaque white backdrop behind the cross-origin GIS iframe on dark pages. */}
      <div
        ref={containerRef}
        inert={isInert}
        style={{ colorScheme: 'light' }}
        className={
          scriptStatus === 'ready'
            ? disabled
              ? 'pointer-events-none flex w-full justify-center opacity-50 transition-opacity duration-150 motion-reduce:transition-none'
              : 'flex w-full justify-center transition-opacity duration-150 motion-reduce:transition-none'
            : 'pointer-events-none invisible absolute inset-0 flex w-full justify-center'
        }
      />
    </div>
  );
}
