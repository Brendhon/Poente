import { useTranslation } from 'react-i18next';
import { ExternalLink } from 'lucide-react';
import type { SourcesBlock as SourcesBlockData } from '../model/atlas-types';

function suggestionsDocument(html: string): string {
  // The provider HTML goes in unmodified; the wrapper only opens its links outside the frame and
  // declares the dark scheme, so the frame stays transparent and the provider's own dark styles apply.
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="color-scheme" content="dark"><base target="_blank"></head><body style="margin:0">${html}</body></html>`;
}

/** Cited pages next to the reply, plus the live Google Search Suggestions in an isolated frame. */
export function SourcesBlock({ block }: { block: SourcesBlockData }) {
  const { t } = useTranslation('assistant');
  return (
    <div className="space-y-2">
      {block.sources.length > 0 ? (
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
            {t('options.sources')}
          </p>
          <ul className="mt-1.5 flex flex-wrap gap-2">
            {block.sources.map((source) => (
              <li key={source.url} className="min-w-0 max-w-full">
                <a
                  href={source.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-full border border-border-subtle bg-bg-elevated px-3 text-xs font-medium text-text-primary transition-colors duration-150 hover:border-border-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-text motion-reduce:transition-none sm:min-h-8"
                >
                  <ExternalLink className="h-3 w-3 shrink-0 text-accent-text" aria-hidden="true" />
                  <span className="truncate">{source.title}</span>
                  <span className="sr-only">{t('controls.newTab')}</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {block.searchSuggestions?.map((html, index) => (
        <div key={index} className="overflow-hidden rounded-lg" style={{ colorScheme: 'dark' }}>
          <iframe
            title={t('options.googleSuggestions')}
            sandbox="allow-popups allow-popups-to-escape-sandbox"
            srcDoc={suggestionsDocument(html)}
            className="block h-16 w-full border-0"
          />
        </div>
      ))}
    </div>
  );
}
