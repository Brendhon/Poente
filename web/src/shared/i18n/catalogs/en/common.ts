import type { CatalogShape } from '../../catalog-shape';
import type { common as ptBRCommon } from '../pt-BR/common';

export const common = {
  language: {
    label: 'Language',
    description: 'Choose the language of the Poente interface. The change applies to this account.',
    saved: 'Language changed to {{language}}.',
    saveError: "We couldn't save the language to your account.",
    retry: 'Try again',
  },
} as const satisfies CatalogShape<typeof ptBRCommon>;
