import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist/**', 'node_modules/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    plugins: {
      'react-hooks': reactHooks,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      '@typescript-eslint/no-explicit-any': 'error',
    },
  },
  {
    // Enforce architectural boundary: shared/ never imports from features/, pages/, layouts/, or app/.
    files: ['src/shared/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@/app/*', '@/layouts/*', '@/features/*', '@/pages/*'],
              message: 'shared/ cannot import from app/, layouts/, features/, or pages/.',
            },
          ],
        },
      ],
    },
  },
  {
    // Enforce architectural boundary: nothing outside src/app/ imports from @/app/*.
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/app/**/*.{ts,tsx}', 'src/main.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@/app/*'],
              message: 'Only src/app/ and src/main.tsx may import from @/app/*.',
            },
          ],
        },
      ],
    },
  },
  prettier,
);
