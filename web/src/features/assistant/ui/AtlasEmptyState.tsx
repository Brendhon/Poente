import { Compass } from 'lucide-react';

export interface AtlasEmptyStateProps {
  inTrip: boolean;
  starters: string[];
  onStart: (text: string) => void;
}

/** First screen of a conversation: what Atlas does here and a few ways to begin. */
export function AtlasEmptyState({ inTrip, starters, onStart }: AtlasEmptyStateProps) {
  return (
    <div className="space-y-4 py-6 text-center">
      <Compass className="mx-auto h-8 w-8 text-accent-text" aria-hidden="true" />
      <p className="mx-auto max-w-sm text-sm leading-relaxed text-text-secondary">
        {inTrip
          ? 'Peça sugestões, ajuste o roteiro ou tire dúvidas sobre o destino. Nada muda sem sua confirmação.'
          : 'Conte para onde quer ir, quando e com quem. O Atlas pergunta só o que faltar e monta a viagem com você.'}
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        {starters.map((starter) => (
          <button
            key={starter}
            type="button"
            onClick={() => onStart(starter)}
            className="min-h-11 rounded-full border border-border-strong bg-bg-elevated px-4 text-sm text-text-primary transition-colors duration-150 hover:border-text-secondary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-text motion-reduce:transition-none"
          >
            {starter}
          </button>
        ))}
      </div>
    </div>
  );
}
