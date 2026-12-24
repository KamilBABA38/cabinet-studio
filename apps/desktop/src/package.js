/* Builds the Windows installer: web page, private data check, program, check again, installer. */
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkFiles, listFiles, readPrivate } from './check-private-data.js';

const here = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
const { version } = JSON.parse(readFileSync(here('package.json'), 'utf8'));
const web = here('dist/web');
const release = here('src-tauri/target/release');
const built = join(release, `bundle/nsis/Cabinet Studio_${version}_x64-setup.exe`);
const installer = here(`dist/Cabinet Studio Setup ${version}.exe`);
const cargoBin = join(process.env.CARGO_HOME ?? join(homedir(), '.cargo'), 'bin');

const env = {
  ...process.env,
  PATH: `${cargoBin}${delimiter}${process.env.PATH}`,
  // Keeps this PC's user name and folders out of the program.
  CARGO_ENCODED_RUSTFLAGS: [
    `--remap-path-prefix=${join(cargoBin, '..')}=cargo`,
    `--remap-path-prefix=${here('src-tauri')}=app`,
  ].join('\x1f'),
};

function run(command) {
  // One text for the shell, because pnpm is a script on Windows. Nothing in it comes from outside.
  const { status } = spawnSync(command, { shell: true, stdio: 'inherit', cwd: here('.'), env });
  if (status !== 0) throw new Error(`Failed: ${command}`);
}

/* Every file that the installer was told to pack, read from the script Tauri generated for NSIS. */
function packedFiles() {
  const script = readFileSync(join(release, 'nsis/x64/installer.nsi'), 'utf8');
  const program = script.match(/^!define MAINBINARYSRCPATH "(.+)"/m)?.[1];
  const files = [...script.matchAll(/^\s*File\s+(?:\/a\s+)?(?:"\/oname=[^"]*"\s+)?"([^"]+)"/gm)];
  const extra = files.map(([, file]) => file).filter((file) => file !== '${MAINBINARYSRCPATH}');
  if (!program || files.length === 0) throw new Error('The installer script has a new format.');
  if (extra.length) throw new Error(`Unexpected files in the installer: ${extra.join(', ')}`);
  return [program];
}

/* The search only means something if the pages are inside the program as they are. */
function checkSearchable(program) {
  const content = readFileSync(program);
  for (const file of listFiles(web).filter((name) => /\.(js|css|svg)$/.test(name)))
    if (!content.includes(readFileSync(file)))
      throw new Error(`${file} is not readable inside the program, so it cannot be checked.`);
}

try {
  if (spawnSync('cargo --version', { shell: true, env }).status !== 0)
    throw new Error('Rust is missing. See "Desktop app" in README.md.');
  const texts = readPrivate();
  rmSync(here('dist'), { recursive: true, force: true });
  rmSync(built, { force: true });

  run('pnpm --filter @studio/designer exec vite build --mode desktop --outDir ../desktop/dist/web');
  checkFiles([web], texts);

  run('pnpm exec tauri build --ci');
  try {
    const packed = packedFiles();
    packed.forEach(checkSearchable);
    checkFiles(packed, texts);
  } catch (error) {
    rmSync(built, { force: true });
    throw error;
  }

  if (!existsSync(built)) throw new Error(`Tauri did not make ${built}`);
  mkdirSync(here('dist'), { recursive: true });
  copyFileSync(built, installer);
  const size = (statSync(installer).size / 1024 / 1024).toFixed(1);
  console.log(
    texts.length
      ? `\nChecked: none of the ${texts.length} private texts on this PC is in the installer.`
      : '\nThis PC has no private files, so there was nothing private to search for.',
  );
  console.log(`Installer (${size} MB): ${installer}`);
} catch (error) {
  console.error(`\n${error.message}\nNo installer was made.`);
  process.exitCode = 1;
}
