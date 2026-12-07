import type { AppLocale } from './locales';
import { common as enCommon } from './catalogs/en/common';
import { common as ptBRCommon } from './catalogs/pt-BR/common';

/** `pt-BR` is the source catalog and the type source; `en` mirrors its shape. */
export const resources = {
  'pt-BR': { common: ptBRCommon },
  en: { common: enCommon },
} as const satisfies Record<AppLocale, Record<string, unknown>>;

export type SourceResources = (typeof resources)['pt-BR'];

export const DEFAULT_NAMESPACE = 'common';
