import * as Dialog from '@radix-ui/react-dialog';
import { RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useApiReadiness } from '@/shared/providers';
import { Button } from './Button';
import { cn } from './cn';

const WAKING_PHRASES = [
  'Passando um café para o servidor abrir os olhos…',
  'Desdobrando os mapas e tirando a poeira da bússola…',
  'Aquecendo os motores para o próximo roteiro…',
  'Quase lá — conferindo o passaporte na nuvem…',
] as const;

const PHRASE_ROTATION_MS = 3_500;

interface PoenteWakeupMarkProps {
  animated: boolean;
}

function PoenteWakeupMark({ animated }: PoenteWakeupMarkProps) {
  return (
    <div
      aria-hidden="true"
      className="relative mx-auto h-20 w-20 shrink-0 overflow-hidden rounded-[1.125rem] border border-text-primary/12"
      style={{
        background: 'linear-gradient(180deg, #24201C 0%, #151311 100%)',
      }}
    >
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 56%, rgba(224, 122, 75, 0.30) 0%, rgba(224, 122, 75, 0.08) 45%, rgba(224, 122, 75, 0) 70%)',
        }}
      />

      <div className="absolute inset-x-0 top-0 h-[56%] overflow-hidden">
        <div
          className={cn(
            'absolute inset-x-0 bottom-[-42%] mx-auto h-9 w-9 rounded-full',
            animated && 'poente-sun-rise motion-reduce:animate-none',
          )}
          style={{
            background: 'linear-gradient(180deg, #F5B37E 0%, #E48454 55%, #CC6033 100%)',
          }}
        />
      </div>

      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 128 128"
        fill="none"
        className="pointer-events-none absolute inset-0 h-full w-full"
      >
        <line
          x1="22"
          y1="77"
          x2="106"
          y2="77"
          stroke="#F3EFE8"
          strokeWidth="4.5"
          strokeLinecap="round"
        />
        <path
          d="M 33 89 Q 48.5 85 64 90 Q 79.5 85 95 89"
          stroke="#E89268"
          strokeWidth="4"
          strokeLinecap="round"
          strokeOpacity="0.9"
        />
        <path
          d="M 46 100 Q 55 97.5 64 101 Q 73 97.5 82 100"
          stroke="#F3EFE8"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeOpacity="0.48"
        />
      </svg>
    </div>
  );
}

function WakingStatusBody() {
  const [phraseIndex, setPhraseIndex] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setPhraseIndex((current) => (current + 1) % WAKING_PHRASES.length);
    }, PHRASE_ROTATION_MS);

    return () => {
      clearInterval(interval);
    };
  }, []);

  return (
    <div className="mt-6 space-y-4">
      <Dialog.Title asChild>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-text-primary">
          Acordando o Poente…
        </h1>
      </Dialog.Title>

      <p
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="min-h-[2.5rem] text-sm font-medium text-accent-text"
      >
        {WAKING_PHRASES[phraseIndex]}
      </p>

      <Dialog.Description className="text-sm leading-relaxed text-text-secondary">
        Para manter o Poente gratuito, nosso servidor tira um cochilo quando ninguém está por aqui.
        Ele costuma acordar em uns 15 segundos — já estamos tentando de novo automaticamente.
      </Dialog.Description>

      <div
        aria-hidden="true"
        className="mx-auto mt-2 h-1.5 w-full overflow-hidden rounded-full bg-bg-elevated"
      >
        <div className="poente-progress-glide h-full w-[200%] motion-reduce:w-full motion-reduce:animate-none motion-reduce:bg-accent-solid" />
      </div>
    </div>
  );
}

export function ApiWakeupOverlay() {
  const { status, retry } = useApiReadiness();
  const isVisible = status === 'waking' || status === 'unavailable';
  const isWaking = status === 'waking';

  return (
    <Dialog.Root open={isVisible}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-bg-canvas/96">
          <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
            <div
              className="absolute -left-24 -top-28 h-[26rem] w-[26rem] rounded-full blur-3xl"
              style={{
                background:
                  'radial-gradient(circle, rgba(224, 122, 75, 0.14) 0%, rgba(224, 122, 75, 0) 70%)',
              }}
            />
            <div
              className="absolute -bottom-32 -right-24 h-[24rem] w-[24rem] rounded-full blur-3xl"
              style={{
                background:
                  'radial-gradient(circle, rgba(130, 180, 232, 0.09) 0%, rgba(130, 180, 232, 0) 70%)',
              }}
            />
          </div>
        </Dialog.Overlay>

        <Dialog.Content
          aria-modal="true"
          onEscapeKeyDown={(event) => {
            event.preventDefault();
          }}
          onPointerDownOutside={(event) => {
            event.preventDefault();
          }}
          onInteractOutside={(event) => {
            event.preventDefault();
          }}
          className="fixed left-1/2 top-1/2 z-50 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-border-subtle bg-bg-surface p-6 text-center shadow-[0_24px_60px_-24px_rgba(0,0,0,0.75)] focus:outline-none sm:p-8"
        >
          <PoenteWakeupMark animated={isWaking} />

          {isWaking ? (
            <WakingStatusBody />
          ) : (
            <div role="alert" className="mt-6 space-y-4">
              <Dialog.Title asChild>
                <h1 className="font-display text-2xl font-semibold tracking-tight text-text-primary">
                  O Poente dormiu pesado hoje
                </h1>
              </Dialog.Title>

              <Dialog.Description className="text-sm leading-relaxed text-text-secondary">
                O servidor demorou mais do que o esperado para acordar. Pode ser um cochilo mais
                fundo na nuvem ou sua conexão oscilando.
              </Dialog.Description>

              <div className="pt-2">
                <Button
                  variant="primary"
                  size="lg"
                  onClick={retry}
                  leftIcon={<RefreshCw className="h-4 w-4" aria-hidden="true" />}
                >
                  Tentar acordar de novo
                </Button>
              </div>
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
