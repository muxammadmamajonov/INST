/* ESLint config for the Muddato frontend (Vite + React 18 + TypeScript).
 *
 * Restores the lint gate that `package.json`'s `lint` script
 * (`eslint . --ext .ts,.tsx --max-warnings 0`) and the installed plugin set
 * (@typescript-eslint, react-hooks, react-refresh) were built for — there was
 * no committed config, so the gate could never run. Classic (.eslintrc) format
 * to match ESLint 8.x's default resolver.
 *
 * Type-aware rules are intentionally NOT enabled (no `parserOptions.project`):
 * `tsc -b` already provides full type checking in CI/build; ESLint here covers
 * the lint layer (unused vars, hook rules, obvious foot-guns) and stays fast.
 */
module.exports = {
  root: true,
  env: { browser: true, es2021: true },
  extends: [
    'eslint:recommended',
    'plugin:@typescript-eslint/recommended',
    'plugin:react-hooks/recommended',
  ],
  parser: '@typescript-eslint/parser',
  parserOptions: {
    ecmaVersion: 'latest',
    sourceType: 'module',
    ecmaFeatures: { jsx: true },
  },
  plugins: ['react-refresh'],
  // Build output, generated declaration dirs, and tool dotfolders are not source.
  ignorePatterns: [
    'dist',
    'public',
    '.tsbuild-node',
    '.wrangler',
    'node_modules',
    '.eslintrc.cjs',
  ],
  rules: {
    'react-refresh/only-export-components': [
      'warn',
      { allowConstantExport: true },
    ],
    // `_` / `_foo` are intentional throwaways (ignored destructure slots, unused
    // args) — the same convention the Python backend uses. Don't flag them.
    '@typescript-eslint/no-unused-vars': [
      'error',
      {
        argsIgnorePattern: '^_',
        varsIgnorePattern: '^_',
        caughtErrorsIgnorePattern: '^_',
        destructuredArrayIgnorePattern: '^_',
      },
    ],
  },
  overrides: [
    {
      // Vite build config runs in Node (uses __dirname / process / node:path).
      files: ['vite.config.ts'],
      env: { node: true },
    },
    {
      // Cloudflare Pages Functions run in the Workers runtime: browser-like
      // globals (fetch/Response/URL/AbortController) plus the ambient
      // PagesFunction type. They are not part of the `src` tsconfig project.
      files: ['functions/**/*.ts'],
      env: { browser: true, worker: true },
    },
  ],
};
