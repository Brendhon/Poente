import type { AppLocale } from './locales';
import { auth as enAuth } from './catalogs/en/auth';
import { common as enCommon } from './catalogs/en/common';
import { profile as enProfile } from './catalogs/en/profile';
import { auth as ptBRAuth } from './catalogs/pt-BR/auth';
import { common as ptBRCommon } from './catalogs/pt-BR/common';
import { profile as ptBRProfile } from './catalogs/pt-BR/profile';

/** `pt-BR` is the source catalog and the type source; `en` mirrors its shape. */
export const resources = {
  'pt-BR': { common: ptBRCommon, auth: ptBRAuth, profile: ptBRProfile },
  en: { common: enCommon, auth: enAuth, profile: enProfile },
} as const satisfies Record<AppLocale, Record<string, unknown>>;

export type SourceResources = (typeof resources)['pt-BR'];

export const DEFAULT_NAMESPACE = 'common';
