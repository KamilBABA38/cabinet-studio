import { defineConfig } from '@playwright/test';

const isCI = Boolean(process.env.CI);
// Copies of the project that are tested at the same time each need their own ports.
const firstPort = Number(process.env.E2E_PORT ?? 4173);
const apps = [
  { name: 'designer', package: '@studio/designer', port: firstPort, build: '' },
  { name: 'studio', package: '@studio/app', port: firstPort + 1, build: '' },
  // The page inside the Windows app, without Windows around it.
  {
    name: 'desktop',
    package: '@studio/designer',
    port: firstPort + 2,
    build: '--mode desktop --outDir dist/desktop',
  },
  // The page that customers open, at an address like the real one. See apps/designer/links.
  { name: 'viewer', package: '@studio/designer', port: firstPort + 3, build: '--mode viewer' },
];
const urlOf = (port: number) => `http://localhost:${String(port)}`;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: 0,
  // Runners have no graphics card, so there the 3D view can need half a minute to open.
  timeout: isCI ? 120_000 : 30_000,
  expect: { timeout: isCI ? 30_000 : 5_000 },
  reporter: isCI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    browserName: 'chromium',
    // Windows always has Edge, so developers need no separate browser download.
    ...(isCI ? {} : { channel: 'msedge' }),
    // Lets WebGL run on machines without a GPU, such as CI runners.
    launchOptions: { args: ['--enable-unsafe-swiftshader'] },
    trace: 'retain-on-failure',
  },
  projects: apps.map(({ name, port }) => ({
    name,
    // LineCraft's stock can only be asked for in the Windows app.
    testMatch: name === 'desktop' ? ['desktop.spec.ts', 'stock.spec.ts'] : `${name}.spec.ts`,
    use: { baseURL: urlOf(port) },
  })),
  webServer: apps.map(({ name, package: pkg, port, build }) => ({
    command: `pnpm --filter ${pkg} exec vite build ${build} && pnpm --filter ${pkg} exec ${
      name === 'viewer'
        ? `node links/serve.mjs ${String(port)}`
        : `vite preview ${build} --port ${String(port)} --strictPort --host localhost`
    }`,
    url: urlOf(port),
    timeout: 60_000,
  })),
});
