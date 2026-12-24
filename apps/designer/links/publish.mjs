/* Puts the customer page and the link service on the owner's Cloudflare account:
     node links/publish.mjs             the page as it is now
     node links/publish.mjs --new-key   the same with a new key; the old setup code stops working
   The first time it signs in with the browser and makes the key. The setup code goes to the clipboard
   and is never shown. Run it only when the owner asks. */
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url)),
  notes = mkdtempSync(join(tmpdir(), 'links-')),
  report = join(notes, 'report.ndjson');

function run(command, { input, quiet = false, cwd = here } = {}) {
  const r = spawnSync(command, {
    cwd,
    shell: true,
    input,
    stdio: [input === undefined ? 'inherit' : 'pipe', quiet ? 'pipe' : 'inherit', 'inherit'],
    env: {
      ...process.env,
      WRANGLER_OUTPUT_FILE_PATH: report,
      WRANGLER_SEND_METRICS: 'false',
      WRANGLER_HIDE_BANNER: 'true',
    },
  });
  return { ok: r.status === 0, text: String(r.stdout ?? '') };
}
const wrangler = (args, o) => run(`pnpm dlx wrangler@4 ${args}`, o);
function must(result, what) {
  if (!result.ok) throw new Error(`${what} did not work. Nothing after it was done.`);
  return result;
}

try {
  must(run('pnpm exec vite build --mode viewer', { cwd: join(here, '..') }), 'Making the page');
  if (/not authenticated/i.test(wrangler('whoami', { quiet: true }).text))
    must(wrangler('login'), 'Signing in to Cloudflare');
  must(wrangler('deploy'), 'The upload');
  const url = readFileSync(report, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line))
    .flatMap((entry) => entry.targets ?? [])
    .find((target) => /^https:\/\/[\w.-]+\.workers\.dev$/.test(target));
  if (!url) throw new Error('The upload worked, but its address was not found.');

  const has = must(wrangler('secret list', { quiet: true }), 'Looking for the key').text;
  if (!/"KEY"/.test(has) || process.argv.includes('--new-key')) {
    const key = randomBytes(32).toString('base64url');
    must(wrangler('secret put KEY', { input: key }), 'Saving the key');
    must(run('clip', { input: `${url}#${key}` }), 'Copying the setup code');
    console.log('\nThe setup code is copied. Paste it in Cabinet Studio: Presentation, 3D link.');
  }
  console.log(`\nThe customer page is at ${url}`);
} catch (error) {
  console.error('\n' + error.message);
  process.exitCode = 1;
} finally {
  rmSync(notes, { recursive: true, force: true });
}
