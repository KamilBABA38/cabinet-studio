/* Gives a release its version number and its list of changes. GitHub runs it before `pnpm package`.

   node src/prepare-release.js <file for the notes> */
import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const parse = (text) => {
  const found = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(text);
  return found && found.slice(1).map(Number);
};
const compare = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

/** The newest release among Git tags, such as v0.2.10, or undefined. Other tags are ignored. */
export function latestTag(tags) {
  return tags.filter(parse).sort((a, b) => compare(parse(b), parse(a)))[0];
}

/**
 * One more than the newest release. A higher version in package.json wins, which is how a bigger
 * step such as 0.3.0 or 1.0.0 is made.
 */
export function nextVersion(base, tags) {
  const wanted = parse(base);
  if (!wanted) throw new Error(`Not a version: ${base}`);
  const latest = latestTag(tags);
  if (!latest || compare(wanted, parse(latest)) > 0) return wanted.join('.');
  const [major, minor, patch] = parse(latest);
  return [major, minor, patch + 1].join('.');
}

export function releaseNotes(subjects) {
  const changes = subjects.filter((line) => line && !line.startsWith('Merge '));
  return `## Changes

${changes.map((line) => `- ${line}`).join('\n') || '- Rebuilt without changes'}

## Install

Download the \`.exe\` file below and open it. Install it over the older version: projects and prices stay.
Windows may warn because the file is not signed: choose **More info**, then **Run anyway**.
`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).split(/\r?\n/);
  const file = fileURLToPath(new URL('../package.json', import.meta.url));
  const settings = JSON.parse(readFileSync(file, 'utf8'));
  const tags = git('tag', '--list', 'v*', '--merged', 'HEAD');
  const latest = latestTag(tags);

  settings.version = nextVersion(settings.version, tags);
  writeFileSync(file, `${JSON.stringify(settings, null, 2)}\n`);
  const notes = process.argv[2];
  if (notes)
    writeFileSync(
      notes,
      releaseNotes(git('log', '--format=%s', latest ? `${latest}..HEAD` : 'HEAD')),
    );
  if (process.env.GITHUB_OUTPUT)
    appendFileSync(process.env.GITHUB_OUTPUT, `version=${settings.version}\n`);
  console.log(`Version ${settings.version}, after ${latest ?? 'no earlier release'}`);
}
