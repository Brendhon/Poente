import type { AppLocale } from './locales';
import { assistant as enAssistant } from './catalogs/en/assistant';
import { auth as enAuth } from './catalogs/en/auth';
import { common as enCommon } from './catalogs/en/common';
import { profile as enProfile } from './catalogs/en/profile';
import { trips as enTrips } from './catalogs/en/trips';
import { assistant as ptBRAssistant } from './catalogs/pt-BR/assistant';
import { auth as ptBRAuth } from './catalogs/pt-BR/auth';
import { common as ptBRCommon } from './catalogs/pt-BR/common';
import { profile as ptBRProfile } from './catalogs/pt-BR/profile';
import { trips as ptBRTrips } from './catalogs/pt-BR/trips';

/** `pt-BR` is the source catalog and the type source; `en` mirrors its shape. */
export const resources = {
  'pt-BR': {
    common: ptBRCommon,
    auth: ptBRAuth,
    profile: ptBRProfile,
    trips: ptBRTrips,
    assistant: ptBRAssistant,
  },
  en: {
    common: enCommon,
    auth: enAuth,
    profile: enProfile,
    trips: enTrips,
    assistant: enAssistant,
  },
} as const satisfies Record<AppLocale, Record<string, unknown>>;

export type SourceResources = (typeof resources)['pt-BR'];

export const DEFAULT_NAMESPACE = 'common';
