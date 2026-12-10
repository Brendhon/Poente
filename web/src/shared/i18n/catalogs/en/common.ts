import type { CatalogShape } from '../../catalog-shape';
import type { common as ptBRCommon } from '../pt-BR/common';

export const common = {
  deck: {
    region: 'Options suggested by Atlas',
    card: 'Option {{index}} of {{total}}',
    position: '{{index}} of {{total}}',
    keep: 'Keep',
    chosen: 'Chosen',
    discard: 'Discard',
    back: 'Previous option',
    send: 'Send picks ({{count}})',
    picked_one: 'You picked {{count}} option',
    picked_other: 'You picked {{count}} options',
    none: 'No option picked. Review the options or ask Atlas for others.',
    review: 'Review',
  },
  language: {
    label: 'Language',
    description: 'Choose the language of the Poente interface. The change applies to this account.',
    saved: 'Language changed to {{language}}.',
    saveError: "We couldn't save the language to your account.",
    retry: 'Try again',
  },
} as const satisfies CatalogShape<typeof ptBRCommon>;
