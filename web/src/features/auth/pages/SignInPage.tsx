import { AlertCircle, ArrowRight, Compass, Loader2, ShieldCheck, Sparkles } from 'lucide-react';
import { useCallback, useRef, useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { isApiWakeupError } from '@/shared/api/api-readiness';
import { getRuntimeConfig } from '@/shared/environment/runtime-config';
import { LanguageSelect, useChangeLocale } from '@/shared/i18n';
import { useApiReadiness } from '@/shared/providers';
import { ROUTES } from '@/shared/routes/routes';
import { sanitizeNextPath, useAuth } from '@/shared/session';
import { Skeleton } from '@/shared/ui';
import { signInWithGoogle } from '../api/auth-api';
import { getSignInErrorMessage } from '../model/auth-errors';
import { GoogleSignInButton } from '../ui/GoogleSignInButton';
import { TravelJournalPreview } from '../ui/TravelJournalPreview';

const PLATFORM_HIGHLIGHTS = [
  {
    icon: Compass,
    title: 'Um roteiro para cada dia',
    description: 'Veja hospedagem, passeios e horários organizados, sem confusão.',
  },
  {
    icon: Sparkles,
    title: 'Ajuda da IA, você decide',
    description: 'O assistente sugere mudanças e só aplica se você aprovar.',
  },
  {
    icon: ShieldCheck,
    title: 'Entre com o Google',
    description: 'Sem criar senha: sua conta é criada na primeira vez que você entra.',
  },
] as const;

export function SignInPage() {
  const { status, bootstrapError, signInWithSession } = useAuth();
  const { waitUntilReady, notifyPossiblySleeping } = useApiReadiness();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const submittingRef = useRef(false);
  const changeLocale = useChangeLocale();

  const nextPath = sanitizeNextPath(searchParams.get('next'));
  const hasDeepNextTarget = nextPath !== ROUTES.home;
  const { googleClientId } = getRuntimeConfig();

  const handleCredential = useCallback(
    async (idToken: string) => {
      if (submittingRef.current) {
        return;
      }
      submittingRef.current = true;
      setIsSubmitting(true);
      setErrorMessage(null);

      const finish = (message: string | null) => {
        if (message !== null) {
          setErrorMessage(message);
        }
        submittingRef.current = false;
        setIsSubmitting(false);
      };

      const attemptSignIn = async () => {
        const session = await signInWithGoogle(idToken);
        signInWithSession(session);
        navigate(nextPath, { replace: true });
      };

      try {
        const ready = await waitUntilReady();
        if (!ready) {
          finish(null);
          return;
        }
        await attemptSignIn();
      } catch (error: unknown) {
        if (isApiWakeupError(error)) {
          const woke = await notifyPossiblySleeping();
          if (!woke) {
            finish(null);
            return;
          }
          try {
            await attemptSignIn();
            return;
          } catch (retryError: unknown) {
            finish(getSignInErrorMessage(retryError));
            return;
          }
        }
        finish(getSignInErrorMessage(error));
      }
    },
    [navigate, nextPath, notifyPossiblySleeping, signInWithSession, waitUntilReady],
  );

  if (status === 'authenticated') {
    return <Navigate to={nextPath} replace />;
  }

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-clip bg-bg-canvas text-text-primary">
      <title>Poente — Planejador de Viagens</title>
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className="poente-horizon-glow absolute -left-32 -top-36 h-[30rem] w-[30rem] rounded-full blur-3xl motion-reduce:animate-none"
          style={{
            background:
              'radial-gradient(circle, rgba(224, 122, 75, 0.14) 0%, rgba(224, 122, 75, 0) 70%)',
          }}
        />
        <div
          className="poente-horizon-glow absolute -bottom-40 -right-28 h-[28rem] w-[28rem] rounded-full blur-3xl motion-reduce:animate-none"
          style={{
            animationDelay: '-8s',
            background:
              'radial-gradient(circle, rgba(130, 180, 232, 0.08) 0%, rgba(130, 180, 232, 0) 70%)',
          }}
        />
      </div>

      <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between px-4 pt-6 md:px-6 lg:px-8 lg:pt-8">
        <div className="inline-flex items-center gap-3">
          <img src="/logo.svg" alt="" className="h-9 w-9 rounded-lg object-contain" />
          <span className="font-display text-xl font-semibold tracking-tight text-text-primary">
            Poente
          </span>
        </div>
        <div className="flex items-center gap-4">
          <span className="hidden text-xs font-medium text-text-secondary sm:inline">
            Planejador de viagens
          </span>
          <div className="w-44">
            <LanguageSelect
              onChange={(locale) => {
                void changeLocale(locale);
              }}
            />
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 items-center px-4 py-8 md:px-6 lg:px-8 lg:py-12">
        <div className="grid w-full items-center gap-8 lg:grid-cols-12 lg:gap-12">
          <section className="space-y-7 lg:col-span-7">
            <div className="poente-enter space-y-3 motion-reduce:animate-none">
              <h1 className="font-display max-w-xl text-3xl font-semibold leading-tight tracking-tight text-text-primary sm:text-4xl lg:text-[2.625rem]">
                Planeje sua viagem{' '}
                <span className="whitespace-nowrap italic font-medium text-accent-text">
                  do seu jeito.
                </span>
              </h1>
              <p className="max-w-lg text-sm leading-relaxed text-text-secondary sm:text-base">
                Guarde roteiros, lugares e gastos em um só lugar, com um assistente de IA para
                ajudar você a planejar com calma.
              </p>
            </div>

            <div className="hidden lg:block">
              <TravelJournalPreview />
            </div>
          </section>

          <section className="lg:col-span-5">
            <div className="poente-glass-surface poente-enter poente-enter-delay-1 rounded-2xl border border-border-subtle p-6 sm:p-8 motion-reduce:animate-none">
              <div className="space-y-1.5">
                <h2 className="font-display text-xl font-semibold tracking-tight text-text-primary">
                  Bem-vindo ao Poente
                </h2>
                <p className="text-sm leading-relaxed text-text-secondary">
                  Entre com sua conta Google para ver e planejar suas viagens.
                </p>
              </div>

              {hasDeepNextTarget && (
                <div className="mt-4 flex items-center gap-2 rounded-lg bg-info-soft px-3 py-2 text-xs text-text-primary">
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-info" aria-hidden="true" />
                  <span>Depois de entrar, você volta para a página que queria abrir.</span>
                </div>
              )}

              <div className="mt-6 space-y-4">
                {status === 'loading' && !bootstrapError ? (
                  <div role="status" aria-label="Verificando sessão" className="space-y-3">
                    <Skeleton className="mx-auto h-11 w-full max-w-[320px] rounded-full" />
                    <Skeleton className="mx-auto h-4 w-48" />
                  </div>
                ) : (
                  <>
                    <GoogleSignInButton
                      clientId={googleClientId}
                      disabled={isSubmitting}
                      onCredential={(idToken) => {
                        void handleCredential(idToken);
                      }}
                    />

                    {isSubmitting && (
                      <div
                        role="status"
                        aria-live="polite"
                        className="flex items-center justify-center gap-2 text-sm text-text-secondary"
                      >
                        <Loader2
                          className="h-4 w-4 animate-spin text-accent-text motion-reduce:animate-none"
                          aria-hidden="true"
                        />
                        <span>Entrando na sua conta...</span>
                      </div>
                    )}

                    {errorMessage && (
                      <div
                        role="alert"
                        className="flex items-start gap-2.5 rounded-xl bg-danger-soft p-3.5 text-sm text-text-primary"
                      >
                        <AlertCircle
                          className="mt-0.5 h-4 w-4 shrink-0 text-danger"
                          aria-hidden="true"
                        />
                        <span>{errorMessage}</span>
                      </div>
                    )}
                  </>
                )}
              </div>

              <ul className="mt-6 space-y-3.5 border-t border-border-subtle pt-5">
                {PLATFORM_HIGHLIGHTS.map(({ icon: Icon, title, description }) => (
                  <li key={title} className="flex items-start gap-3">
                    <Icon className="mt-0.5 h-4 w-4 shrink-0 text-accent-text" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-text-primary">{title}</p>
                      <p className="text-xs leading-relaxed text-text-secondary">{description}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
