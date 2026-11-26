import { AlertCircle, ArrowRight, Compass, Loader2, ShieldCheck, Sparkles } from 'lucide-react';
import { useCallback, useRef, useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { getRuntimeConfig } from '@/shared/environment/runtime-config';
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
    title: 'Roteiro claro por dia',
    description: 'Acomodações, passeios e horários sem sobreposição.',
  },
  {
    icon: Sparkles,
    title: 'IA sempre sob seu controle',
    description: 'Propostas de ajuste aplicadas somente com sua confirmação.',
  },
  {
    icon: ShieldCheck,
    title: 'Acesso rápido com Google',
    description: 'Conta criada automaticamente, sem senhas extras.',
  },
] as const;

export function SignInPage() {
  const { status, bootstrapError, signInWithSession } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const submittingRef = useRef(false);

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

      try {
        const session = await signInWithGoogle(idToken);
        signInWithSession(session);
        navigate(nextPath, { replace: true });
      } catch (error: unknown) {
        setErrorMessage(getSignInErrorMessage(error));
        submittingRef.current = false;
        setIsSubmitting(false);
      }
    },
    [navigate, nextPath, signInWithSession],
  );

  if (status === 'authenticated') {
    return <Navigate to={nextPath} replace />;
  }

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-clip bg-[var(--color-bg-canvas)] text-[var(--color-text-primary)]">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className="afora-aurora-blob absolute -left-32 -top-36 h-[30rem] w-[30rem] rounded-full blur-3xl motion-reduce:animate-none"
          style={{
            background:
              'radial-gradient(circle, rgba(132, 67, 164, 0.16) 0%, rgba(132, 67, 164, 0) 70%)',
          }}
        />
        <div
          className="afora-aurora-blob absolute -bottom-40 -right-28 h-[28rem] w-[28rem] rounded-full blur-3xl motion-reduce:animate-none"
          style={{
            animationDelay: '-8s',
            background:
              'radial-gradient(circle, rgba(96, 165, 250, 0.09) 0%, rgba(96, 165, 250, 0) 70%)',
          }}
        />
      </div>

      <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between px-4 pt-6 md:px-6 lg:px-8 lg:pt-8">
        <div className="inline-flex items-center gap-3">
          <img src="/logo.png" alt="" className="h-9 w-9 rounded-xl object-contain" />
          <span className="text-lg font-semibold tracking-tight text-[var(--color-text-primary)]">
            Afora
          </span>
        </div>
        <span className="text-xs font-medium text-[var(--color-text-secondary)]">
          Planejador de viagens
        </span>
      </header>

      <main className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 items-center px-4 py-8 md:px-6 lg:px-8 lg:py-12">
        <div className="grid w-full items-center gap-8 lg:grid-cols-12 lg:gap-12">
          <section className="space-y-7 lg:col-span-7">
            <div className="afora-enter space-y-3 motion-reduce:animate-none">
              <h1 className="max-w-xl text-2xl font-semibold leading-tight tracking-tight text-[var(--color-text-primary)] sm:text-3xl lg:text-4xl">
                Cada dia da viagem, claro{' '}
                <span className="text-[var(--color-accent-text)]">no seu ritmo.</span>
              </h1>
              <p className="max-w-lg text-sm leading-relaxed text-[var(--color-text-secondary)] sm:text-base">
                Reúna roteiros dia a dia, lugares, custos e um assistente de IA em um espaço calmo
                feito para planejar sem ruído.
              </p>
            </div>

            <div className="hidden lg:block">
              <TravelJournalPreview />
            </div>
          </section>

          <section className="lg:col-span-5">
            <div className="afora-glass-surface afora-enter afora-enter-delay-1 rounded-2xl border border-[var(--color-border-subtle)] p-6 sm:p-8 motion-reduce:animate-none">
              <div className="space-y-1.5">
                <h2 className="text-xl font-semibold tracking-tight text-[var(--color-text-primary)]">
                  Entre no Afora
                </h2>
                <p className="text-sm leading-relaxed text-[var(--color-text-secondary)]">
                  Continue com sua conta Google para acessar suas viagens.
                </p>
              </div>

              {hasDeepNextTarget && (
                <div className="mt-4 flex items-center gap-2 rounded-lg bg-[var(--color-info-soft)] px-3 py-2 text-xs text-[var(--color-text-primary)]">
                  <ArrowRight
                    className="h-3.5 w-3.5 shrink-0 text-[var(--color-info)]"
                    aria-hidden="true"
                  />
                  <span>Você voltará automaticamente à tela solicitada após entrar.</span>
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
                        className="flex items-center justify-center gap-2 text-sm text-[var(--color-text-secondary)]"
                      >
                        <Loader2
                          className="h-4 w-4 animate-spin text-[var(--color-accent-text)] motion-reduce:animate-none"
                          aria-hidden="true"
                        />
                        <span>Entrando na sua conta...</span>
                      </div>
                    )}

                    {errorMessage && (
                      <div
                        role="alert"
                        className="flex items-start gap-2.5 rounded-xl bg-[var(--color-danger-soft)] p-3.5 text-sm text-[var(--color-text-primary)]"
                      >
                        <AlertCircle
                          className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-danger)]"
                          aria-hidden="true"
                        />
                        <span>{errorMessage}</span>
                      </div>
                    )}
                  </>
                )}
              </div>

              <ul className="mt-6 space-y-3.5 border-t border-[var(--color-border-subtle)] pt-5">
                {PLATFORM_HIGHLIGHTS.map(({ icon: Icon, title, description }) => (
                  <li key={title} className="flex items-start gap-3">
                    <Icon
                      className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-accent-text)]"
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[var(--color-text-primary)]">
                        {title}
                      </p>
                      <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                        {description}
                      </p>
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
