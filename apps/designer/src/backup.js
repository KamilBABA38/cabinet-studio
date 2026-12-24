/* All projects in one file, and bringing them back. Pure and unit-tested.
   A backup never replaces a project: one that is different here is added beside it. */
const isId = (id) => typeof id === 'string' && /^[\w-]{1,60}$/.test(id) && id !== '__proto__';
const FROM = ' (from backup)';

/* Is it the same design? When it was saved and which copy it is does not matter. */
const content = (p) => JSON.stringify({ ...p, id: '', updated: 0 });

export const isBackup = (o) => o?.kabinetBackup === 1 && Array.isArray(o.projects);

export const makeBackup = (parts) => ({ kabinetBackup: 1, ...parts });

/**
 * @param {Record<string, object>} here the projects on this computer, by id
 * @param {object[]} coming the projects from the backup
 * @param {() => string} newId
 * @returns {{ projects: Record<string, object>, added: number, copies: number, same: number }}
 */
export function addProjects(here, coming, newId) {
  const projects = { ...here },
    known = new Set(Object.values(here).map(content));
  let added = 0,
    copies = 0,
    same = 0;
  const put = (p) => {
    projects[p.id] = p;
    known.add(content(p));
  };
  for (const p of coming) {
    const copy = { ...p, name: p.name + FROM };
    if (known.has(content(p)) || known.has(content(copy))) same++;
    else if (isId(p.id) && !Object.hasOwn(projects, p.id)) {
      put(p);
      added++;
    } else {
      put({ ...copy, id: newId() });
      copies++;
    }
  }
  return { projects, added, copies, same };
}

/* Would opening `file` in place of `here` lose later work? */
export const losesWork = (here, file) =>
  !!here && (here.updated || 0) > (file.updated || 0) && content(here) !== content(file);
