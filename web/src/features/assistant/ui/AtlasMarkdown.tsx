import { useId, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import Markdown, { type Components } from 'react-markdown';
import remarkBreaks from 'remark-breaks';
import remarkGfm from 'remark-gfm';

// Every Markdown heading level becomes h3: the chat sits under the page's h1/h2, and proposal
// cards already use h3.
function Heading({ children }: { children?: ReactNode }) {
  return <h3 className="mb-1 mt-4 font-semibold text-text-primary first:mt-0">{children}</h3>;
}

const COMPONENTS: Components = {
  h1: Heading,
  h2: Heading,
  h3: Heading,
  h4: Heading,
  h5: Heading,
  h6: Heading,
  p: ({ children }) => <p className="my-2 first:mt-0 last:mb-0">{children}</p>,
  strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
  ul: ({ children }) => <ul className="my-2 list-disc space-y-1 pl-5">{children}</ul>,
  ol: ({ children }) => <ol className="my-2 list-decimal space-y-1 pl-5">{children}</ol>,
  hr: () => <hr className="my-4 border-border-subtle" />,
  blockquote: ({ children }) => (
    <blockquote className="my-2 border-l-2 border-border-strong pl-3 text-text-secondary">
      {children}
    </blockquote>
  ),
  a: function ExternalLink({ href, children }) {
    const { t } = useTranslation('assistant');
    const descriptionId = useId();
    return (
      <>
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          aria-describedby={descriptionId}
          className="font-medium text-accent-text underline underline-offset-2"
        >
          {children}
        </a>
        <span id={descriptionId} hidden>
          {t('controls.newTab')}
        </span>
      </>
    );
  },
  code: ({ children }) => (
    <code className="rounded bg-bg-elevated px-1 py-0.5 font-mono text-xs">{children}</code>
  ),
  table: ({ children }) => (
    <div className="my-2 overflow-x-auto">
      <table className="w-full border-collapse text-left">{children}</table>
    </div>
  ),
  th: ({ children }) => (
    <th className="border-b border-border-strong px-2 py-1 font-semibold">{children}</th>
  ),
  td: ({ children }) => <td className="border-b border-border-subtle px-2 py-1">{children}</td>,
};

/**
 * Renders an Atlas reply's Markdown as React elements; single line breaks stay breaks, as models
 * write them. Raw HTML and images are dropped, so a reply never injects markup or loads remote
 * content.
 */
export function AtlasMarkdown({ text }: { text: string }) {
  return (
    <Markdown
      remarkPlugins={[remarkGfm, remarkBreaks]}
      components={COMPONENTS}
      skipHtml
      disallowedElements={['img']}
    >
      {text}
    </Markdown>
  );
}
