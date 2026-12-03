export const APP_URL_PLACEHOLDER = '__POENTE_APP_URL__';

const SHARED_ITINERARY_TITLE = 'Roteiro compartilhado · Poente';
const SHARED_ITINERARY_DESCRIPTION =
  'Confira o roteiro completo dia a dia, horários e locais no Poente — sem precisar criar conta.';
const SHARED_ITINERARY_IMAGE_ALT = 'Prévia de roteiro compartilhado do Poente';

function normalizeOrigin(appUrl: string): string {
  return appUrl.trim().replace(/\/+$/, '');
}

function replaceRequired(
  html: string,
  pattern: RegExp,
  replacement: string,
  label: string,
): string {
  if (!pattern.test(html)) {
    throw new Error(`Expected HTML metadata tag missing for ${label}`);
  }
  return html.replace(pattern, () => replacement);
}

/** Injects the normalized build-time public origin into HTML metadata placeholders. */
export function injectAppUrlMeta(html: string, appUrl: string): string {
  return html.replaceAll(APP_URL_PLACEHOLDER, normalizeOrigin(appUrl));
}

/** Derives static Open Graph and noindex HTML for `/itinerary` from the built `index.html`. */
export function buildSharedItineraryHtml(builtIndexHtml: string, appUrl: string): string {
  const origin = normalizeOrigin(appUrl);
  const ogImageUrl = `${origin}/og-itinerary.png`;
  let output = injectAppUrlMeta(builtIndexHtml, origin);

  output = replaceRequired(
    output,
    /<title>[\s\S]*?<\/title>/,
    `<title>${SHARED_ITINERARY_TITLE}</title>`,
    '<title>',
  );
  output = replaceRequired(
    output,
    /<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/,
    '<meta name="robots" content="noindex, nofollow" />',
    'meta[name="robots"]',
  );
  // Shared links carry a private token fragment and vary per itinerary, so strip canonical.
  output = replaceRequired(
    output,
    /[ \t]*<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>[ \t]*\r?\n?/,
    '',
    'link[rel="canonical"]',
  );
  output = replaceRequired(
    output,
    /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/,
    `<meta name="description" content="${SHARED_ITINERARY_DESCRIPTION}" />`,
    'meta[name="description"]',
  );
  output = replaceRequired(
    output,
    /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/,
    `<meta property="og:url" content="${origin}/itinerary" />`,
    'meta[property="og:url"]',
  );
  output = replaceRequired(
    output,
    /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/,
    `<meta property="og:title" content="${SHARED_ITINERARY_TITLE}" />`,
    'meta[property="og:title"]',
  );
  output = replaceRequired(
    output,
    /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/,
    `<meta property="og:description" content="${SHARED_ITINERARY_DESCRIPTION}" />`,
    'meta[property="og:description"]',
  );
  output = replaceRequired(
    output,
    /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/,
    `<meta property="og:image" content="${ogImageUrl}" />`,
    'meta[property="og:image"]',
  );
  output = replaceRequired(
    output,
    /<meta\s+property="og:image:alt"\s+content="[^"]*"\s*\/?>/,
    `<meta property="og:image:alt" content="${SHARED_ITINERARY_IMAGE_ALT}" />`,
    'meta[property="og:image:alt"]',
  );
  output = replaceRequired(
    output,
    /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/,
    `<meta name="twitter:title" content="${SHARED_ITINERARY_TITLE}" />`,
    'meta[name="twitter:title"]',
  );
  output = replaceRequired(
    output,
    /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/,
    `<meta name="twitter:description" content="${SHARED_ITINERARY_DESCRIPTION}" />`,
    'meta[name="twitter:description"]',
  );
  output = replaceRequired(
    output,
    /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/,
    `<meta name="twitter:image" content="${ogImageUrl}" />`,
    'meta[name="twitter:image"]',
  );
  output = replaceRequired(
    output,
    /<meta\s+name="twitter:image:alt"\s+content="[^"]*"\s*\/?>/,
    `<meta name="twitter:image:alt" content="${SHARED_ITINERARY_IMAGE_ALT}" />`,
    'meta[name="twitter:image:alt"]',
  );

  return output;
}
