import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { APP_URL_PLACEHOLDER, buildSharedItineraryHtml, injectAppUrlMeta } from './html-meta';

const INDEX_HTML_PATH = path.resolve(import.meta.dirname, '../../../index.html');

describe('html-meta', () => {
  it('replaces all origin placeholders in web/index.html with normalized absolute URLs', () => {
    const rawHtml = fs.readFileSync(INDEX_HTML_PATH, 'utf8');
    expect(rawHtml).toContain(APP_URL_PLACEHOLDER);

    const rendered = injectAppUrlMeta(rawHtml, '  https://poente.example.com///  ');

    expect(rendered).not.toContain(APP_URL_PLACEHOLDER);
    expect(rendered).toContain('<link rel="canonical" href="https://poente.example.com/" />');
    expect(rendered).toContain('<meta property="og:url" content="https://poente.example.com/" />');
    expect(rendered).toContain(
      '<meta property="og:image" content="https://poente.example.com/og-image.png" />',
    );
    expect(rendered).toContain(
      '<meta name="twitter:image" content="https://poente.example.com/og-image.png" />',
    );
    expect(rendered).toContain('<meta property="og:image:width" content="1200" />');
    expect(rendered).toContain('<meta property="og:image:height" content="630" />');
  });

  it('builds /itinerary HTML with noindex, dedicated OG metadata, and preserved bundle assets', () => {
    const rawHtml = fs.readFileSync(INDEX_HTML_PATH, 'utf8');
    const simulatedBuilt = injectAppUrlMeta(
      rawHtml.replace(
        '<script type="module" src="/src/main.tsx"></script>',
        '<link rel="stylesheet" crossorigin href="/assets/index-abc.css">\n    <script type="module" crossorigin src="/assets/index-abc.js"></script>',
      ),
      'https://poente.example.com',
    );

    const itineraryHtml = buildSharedItineraryHtml(simulatedBuilt, 'https://poente.example.com/');

    expect(itineraryHtml).not.toContain(APP_URL_PLACEHOLDER);
    expect(itineraryHtml).toContain('<title>Roteiro compartilhado · Poente</title>');
    expect(itineraryHtml).toContain('<meta name="robots" content="noindex, nofollow" />');
    expect(itineraryHtml).not.toContain('rel="canonical"');
    expect(itineraryHtml).toContain(
      '<meta property="og:url" content="https://poente.example.com/itinerary" />',
    );
    expect(itineraryHtml).toContain(
      '<meta property="og:title" content="Roteiro compartilhado · Poente" />',
    );
    expect(itineraryHtml).toContain(
      '<meta property="og:image" content="https://poente.example.com/og-itinerary.png" />',
    );
    expect(itineraryHtml).toContain(
      '<meta name="twitter:image" content="https://poente.example.com/og-itinerary.png" />',
    );
    expect(itineraryHtml).toContain('/assets/index-abc.css');
    expect(itineraryHtml).toContain('/assets/index-abc.js');
  });

  it('throws loudly if expected metadata tags are missing from the HTML template', () => {
    expect(() =>
      buildSharedItineraryHtml('<html><head></head></html>', 'https://poente.example.com'),
    ).toThrow(/Expected HTML metadata tag missing/);
  });
});
