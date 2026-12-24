/* In the browser version the private files are there before the first start. In the desktop app the
   owner can add or replace them at any time, so each new version of a file is taken over once. After
   that the app's own saved data counts, and edits made in the app are kept. */
const MARK = 'kd.desktopFiles';

const hasPrice = (item) => item.price != null || Object.keys(item.prices ?? {}).length > 0;
const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

function read(storage, key, fallback) {
  try {
    return JSON.parse(storage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

/* Tells one version of a text from the next. Not for security. */
export function fingerprint(text) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  return `${text.length}-${(hash >>> 0).toString(36)}`;
}

function parseSaved(text) {
  const saved = JSON.parse(text);
  if (!isObject(saved) || !isObject(JSON.parse(saved['kd.projects']))) throw new Error('format');
  return saved;
}

/* Adds the projects and catalogs the app does not have. Nothing already saved is replaced. */
function addMissing(storage, saved) {
  const projects = read(storage, 'kd.projects', {});
  storage.setItem(
    'kd.projects',
    JSON.stringify({ ...JSON.parse(saved['kd.projects']), ...projects }),
  );
  const catalogs = read(storage, 'kd.catalogs', []);
  const known = new Set(catalogs.map(({ id }) => id));
  const more = JSON.parse(saved['kd.catalogs'] ?? '[]').filter(({ id }) => !known.has(id));
  if (more.length) storage.setItem('kd.catalogs', JSON.stringify([...catalogs, ...more]));
}

/* `priced` holds only the items that have a price in the file; the other items keep theirs. */
function setPrices(storage, priced) {
  const catalogs = read(storage, 'kd.catalogs', []);
  const catalog = catalogs.find(({ id }) => id === 'linecraft');
  if (!catalog) return; // First start: core.js builds the catalog from the same file.
  const byCode = new Map(priced.map((item) => [item.code, item]));
  catalog.items = catalog.items.map((item) => {
    const update = byCode.get(item.code);
    if (!update) return item;
    const next = { ...item, price: update.price, prices: update.prices, asm: update.asm };
    if (!next.prices) delete next.prices;
    if (!next.asm) delete next.asm;
    return next;
  });
  storage.setItem('kd.catalogs', JSON.stringify(catalogs));
}

/**
 * @param {Storage} storage
 * @param {{ pricesText: string, projectsText: string }} files texts of the two files, '' if missing
 * @param {object[]} items the LineCraft catalog with the prices from `pricesText`
 * @returns {string[]} problems to show to the user
 */
export function takeOverFiles(storage, { pricesText, projectsText }, items) {
  const problems = [];
  const done = read(storage, MARK, {});
  const isNew = (name, text) => text !== '' && done[name] !== fingerprint(text);
  let catalogCameWithProjects = false;

  if (isNew('projects', projectsText)) {
    try {
      const saved = parseSaved(projectsText);
      if (storage.getItem('kd.projects') === null) {
        for (const [key, value] of Object.entries(saved))
          if (key.startsWith('kd.')) storage.setItem(key, value);
        // As in the browser version, that copy's own prices count, with the user's changes in them.
        catalogCameWithProjects = read(storage, 'kd.catalogs', []).some(
          ({ id, items: own }) => id === 'linecraft' && own.some(hasPrice),
        );
      } else addMissing(storage, saved);
      done.projects = fingerprint(projectsText);
    } catch {
      problems.push('projects.json could not be read, so no projects were added from it.');
    }
  }
  if (isNew('prices', pricesText)) {
    const priced = items.filter(hasPrice);
    if (priced.length === 0) {
      problems.push('No prices were found in linecraft-prices.txt.');
    } else {
      try {
        if (!catalogCameWithProjects) setPrices(storage, priced);
        done.prices = fingerprint(pricesText);
      } catch {
        problems.push('The prices in linecraft-prices.txt could not be saved.');
      }
    }
  }
  if (Object.keys(done).length) storage.setItem(MARK, JSON.stringify(done));
  return problems;
}
