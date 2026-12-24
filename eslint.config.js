import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig(
  globalIgnores([
    '**/dist/',
    '**/target/',
    'coverage/',
    'playwright-report/',
    'test-results/',
    // Other checkouts of this repository, which run their own checks.
    '.claude/worktrees/',
  ]),
  js.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    extends: [tseslint.configs.strictTypeChecked, tseslint.configs.stylisticTypeChecked],
    languageOptions: { parserOptions: { projectService: true } },
  },
  {
    files: ['apps/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat['recommended-latest']],
  },
  {
    files: ['apps/designer/src/**/*.js', 'apps/desktop/src-tauri/src/*.page.js'],
    languageOptions: { globals: globals.browser },
  },
  {
    files: [
      'apps/desktop/src/**/*.js',
      'apps/designer/vite.config.js',
      'apps/designer/links/**/*.mjs',
    ],
    languageOptions: { globals: globals.node },
  },
  {
    // Run in Node.js and hand functions to a page in a browser.
    files: ['apps/designer/bench/**/*.mjs', 'apps/designer/links/media.mjs'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
  {
    files: ['**/*.cjs'],
    languageOptions: { globals: { module: 'writable' } },
  },
);
