/* Fails if anything from the owner's private folder is inside the given files.
   It never prints a price or a project, only where it found one.

   node src/check-private-data.js [--private <folder>] <file or folder>... */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, parse } from 'node:path';
import { fileURLToPath } from 'node:url';

const PRIVATE = fileURLToPath(new URL('../../designer/private', import.meta.url));
const PIECE = 48;

/* Quotes, backslashes and spaces change when text is copied into code, so they do not count. */
const plain = (text) => text.replace(/\\[nrt]|["'`\\\s]/g, '');
const bytes = (text) => Buffer.from(text, 'utf8').toString('latin1');

function pieces(text) {
  const all = [];
  for (let i = 0; i + PIECE <= text.length; i += PIECE) all.push(text.slice(i, i + PIECE));
  return all.length ? all : [text];
}

/**
 * Texts that may not appear anywhere, each with a name that is safe to print.
 * @returns {{ name: string, text: string }[]}
 */
export function privateTexts({ prices = '', projects = '' }) {
  const found = [];
  const add = (name, text) => {
    const short = bytes(plain(text));
    if (short.length >= 6) found.push({ name, text: short });
  };
  prices.split(/\r?\n/).forEach((line, n) => {
    if (/\|.*[1-9]/.test(line)) add(`linecraft-prices.txt line ${n + 1}`, line);
  });
  if (projects) {
    for (const [key, value] of Object.entries(JSON.parse(projects))) {
      const data = JSON.parse(value);
      if (key.startsWith('kd.catalogs')) {
        // Codes and sizes are public. Prices are not.
        for (const item of data.flatMap((catalog) => catalog.items)) {
          if (item.price) add(`${key} ${item.code}`, JSON.stringify(item));
          if (Object.values(item.prices ?? {}).some(Boolean))
            add(`${key} ${item.code}`, JSON.stringify(item.prices));
        }
      } else if (key === 'kd.projects') {
        Object.entries(data).forEach(([id, project], n) => {
          add(`project ${n + 1} (id)`, id);
          for (const piece of pieces(plain(JSON.stringify(project))))
            add(`project ${n + 1}`, piece);
        });
      } else if (key === 'kd.settings') {
        for (const field of ['company', 'phone']) add(`${key} ${field}`, String(data[field] ?? ''));
      }
    }
  }
  return found;
}

export function findPrivate(content, texts) {
  const text = plain(content.toString('latin1'));
  return texts.filter((secret) => text.includes(secret.text)).map(({ name }) => name);
}

export function readPrivate(folder = PRIVATE) {
  const read = (name) =>
    existsSync(join(folder, name)) ? readFileSync(join(folder, name), 'utf8') : '';
  return privateTexts({ prices: read('linecraft-prices.txt'), projects: read('projects.json') });
}

export function listFiles(path) {
  if (!statSync(path).isDirectory()) return [path];
  return readdirSync(path, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name));
}

/** Throws if one of the files contains private data or is itself one of the private files. */
export function checkFiles(paths, texts) {
  const files = paths.flatMap(listFiles);
  if (files.length === 0) throw new Error('There was nothing to check.');
  const problems = files.flatMap((file) => {
    const { base } = parse(file);
    if (base === 'linecraft-prices.txt' || base === 'projects.json')
      return [`${file} is a private file`];
    const found = findPrivate(readFileSync(file), texts);
    return found.length
      ? [`${file} contains ${found.length} private texts, such as ${found.slice(0, 3).join(', ')}`]
      : [];
  });
  if (problems.length) throw new Error(`PRIVATE DATA FOUND\n${problems.join('\n')}`);
  return files.length;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const folder = args[0] === '--private' ? args.splice(0, 2)[1] : PRIVATE;
  try {
    const texts = readPrivate(folder);
    const count = checkFiles(args, texts);
    console.log(`No private data in ${count} files (searched for ${texts.length} texts).`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
