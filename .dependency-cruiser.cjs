/**
 * Enforces the layering in docs/architecture.md:
 * units <- catalog <- design <- quote <- apps
 *
 * @type {import('dependency-cruiser').IConfiguration}
 */
module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      from: {},
      to: { circular: true },
    },
    {
      name: 'packages-do-not-use-apps',
      severity: 'error',
      from: { path: '^packages/' },
      to: { path: '^apps/' },
    },
    {
      name: 'packages-stay-ui-free',
      comment: 'Domain code must run in a browser, on a server and in tests without a screen.',
      severity: 'error',
      from: { path: '^packages/' },
      to: { path: 'node_modules/(react|react-dom|three|zustand|electron|@react-three)/' },
    },
    {
      name: 'units-is-the-bottom-layer',
      severity: 'error',
      from: { path: '^packages/units/' },
      to: { path: '^packages/(?!units/)' },
    },
    {
      name: 'catalog-uses-only-units',
      severity: 'error',
      from: { path: '^packages/catalog/' },
      to: { path: '^packages/(?!catalog/|units/)' },
    },
    {
      name: 'design-does-not-use-quote',
      severity: 'error',
      from: { path: '^packages/design/' },
      to: { path: '^packages/quote/' },
    },
    {
      name: 'no-deep-imports',
      comment: 'Import a package by name, never a file inside it.',
      severity: 'error',
      from: { path: '^(?:packages|apps)/([^/]+)/' },
      to: {
        path: '^packages/[^/]+/src/',
        pathNot: '^packages/(?:$1/|[^/]+/src/index[.]ts$)',
      },
    },
    {
      name: 'not-resolvable',
      severity: 'error',
      from: {},
      to: { couldNotResolve: true },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    exclude: { path: '(^|/)(dist|coverage|target)/' },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.base.json' },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'types', 'default'],
      extensions: ['.ts', '.tsx', '.js', '.json'],
    },
  },
};
