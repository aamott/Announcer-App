// Flat ESLint config shared across the AnnounceIt monorepo.
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactPlugin from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import betterTailwindcss from 'eslint-plugin-better-tailwindcss';
import sonarjs from 'eslint-plugin-sonarjs';

const tailwindRecommended = betterTailwindcss.configs['recommended-error'];

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/build/**',
      '**/node_modules/**',
      '**/.wrangler/**',
      // Vite 5 temporary config bundles; keep .prettierignore in sync.
      'vitest.workspace.ts.timestamp-[0-9]*-[0-9a-f]*.mjs',
      '{apps,packages}/*/{vite,vitest}.config.ts.timestamp-[0-9]*-[0-9a-f]*.mjs',
      // Ephemeral static design mockups; throwaway artifacts, not product code.
      'plans/ui-overhaul/mockup/**',
    ],
  },
  {
    // Node scripts (plain JS) run in the Node runtime; declare its globals.
    files: ['scripts/**/*.{js,mjs,cjs}', 'packages/*/scripts/**/*.{js,mjs,cjs}'],
    languageOptions: {
      globals: { process: 'readonly', console: 'readonly', fetch: 'readonly', URL: 'readonly' },
    },
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  // SonarQube's JS/TS rules ported to ESLint, so pre-push verify catches the
  // same class of findings SonarCloud reports on PRs. Must precede blocks that
  // override settings (its recommended config sets react.version to a sentinel).
  sonarjs.configs.recommended,
  {
    rules: {
      // Deferred intentionally: complexity remediation is planned as focused
      // follow-up work rather than large mechanical extractions in this pass.
      'sonarjs/cognitive-complexity': 'off',
      // Documented aliases such as IsoTimestamp carry domain meaning in the
      // shared contracts even when their underlying TypeScript type is string.
      'sonarjs/redundant-type-aliases': 'off',
    },
  },
  {
    files: ['e2e/**/*.spec.ts'],
    rules: {
      // Playwright specs use conditional skips with explicit reasons to gate
      // hosted-environment tests when local Supabase/E2E config is absent.
      'sonarjs/no-skipped-tests': 'off',
    },
  },
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      parserOptions: {
        ecmaFeatures: { jsx: true },
      },
    },
    plugins: {
      react: reactPlugin,
      'react-hooks': reactHooks,
    },
    rules: {
      // TypeScript checks undefined identifiers itself, and no-undef is unaware of
      // DOM/Worker globals (fetch, etc.). Recommended off for TS by typescript-eslint.
      'no-undef': 'off',
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
    settings: {
      react: { version: 'detect' },
    },
  },
  {
    files: ['**/*.{ts,tsx}'],
    plugins: tailwindRecommended.plugins,
    rules: {
      ...tailwindRecommended.rules,
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['*.module.css', '**/*.module.css'],
              message:
                'CSS modules are prohibited. Use semantic Tailwind utilities or shared primitives/variants instead.',
            },
          ],
        },
      ],
      'better-tailwindcss/enforce-consistent-line-wrapping': [
        'error',
        { printWidth: 100, preferSingleLine: true, strictness: 'loose' },
      ],
      'better-tailwindcss/no-restricted-classes': [
        'error',
        {
          restrict: [
            {
              pattern: '\\[',
              message:
                'Avoid arbitrary Tailwind values and variants. Add a semantic token or component variant instead; document rare exceptions.',
            },
            {
              pattern: '!',
              message:
                'Avoid important modifiers. Fix specificity or ownership instead of forcing utility precedence.',
            },
          ],
        },
      ],
    },
    settings: {
      'better-tailwindcss': {
        entryPoint: 'apps/dashboard/src/index.css',
      },
    },
  },
);
