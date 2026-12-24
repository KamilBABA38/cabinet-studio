import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { addProjects, isBackup, losesWork, makeBackup } from './backup.js';

const project = (id, name, more = {}) => ({ id, name, items: [], updated: 1, ...more });
const ids = () => {
  let n = 0;
  return () => 'new' + ++n;
};

describe('bringing a backup back', () => {
  it('adds what is not here', () => {
    const r = addProjects({ a: project('a', 'A') }, [project('b', 'B')], ids());
    expect(Object.keys(r.projects)).toEqual(['a', 'b']);
    expect([r.added, r.copies, r.same]).toEqual([1, 0, 0]);
  });
  it('leaves out what is the same, whenever it was saved', () => {
    const here = { a: project('a', 'A', { updated: 9 }) };
    const r = addProjects(here, [project('a', 'A')], ids());
    expect(r.projects).toEqual(here);
    expect(r.same).toBe(1);
  });
  it('puts a different version beside the one that is here', () => {
    const here = { a: project('a', 'A', { items: [1, 2] }) };
    const r = addProjects(here, [project('a', 'A', { items: [1] })], ids());
    expect(r.projects.a).toBe(here.a);
    expect(r.projects.new1).toMatchObject({ id: 'new1', name: 'A (from backup)', items: [1] });
    expect(r.copies).toBe(1);
  });
  it('adds nothing the second time', () => {
    const coming = [project('a', 'A', { items: [1] }), project('b', 'B')],
      newId = ids(),
      once = addProjects({ a: project('a', 'A') }, coming, newId),
      twice = addProjects(once.projects, coming, newId);
    expect(twice.projects).toEqual(once.projects);
    expect(twice.same).toBe(2);
  });
  it('gives a project with an unusable id a new one', () => {
    for (const id of ['', '"><b>', '__proto__', undefined, 5]) {
      const r = addProjects({}, [project(id, 'A')], ids());
      expect(Object.keys(r.projects)).toEqual(['new1']);
    }
    expect(Object.keys(addProjects({}, [project('constructor', 'A')], ids()).projects)).toEqual([
      'constructor',
    ]);
  });
  it('never changes or removes a project that is here', async () => {
    const list = fc.array(
      fc.record({
        id: fc.constantFrom('a', 'b', 'c', 'd'),
        name: fc.constantFrom('A', 'B'),
        items: fc.array(fc.nat(3), { maxLength: 2 }),
        updated: fc.nat(5),
      }),
      { maxLength: 6 },
    );
    await fc.assert(
      fc.property(list, list, (old, coming) => {
        const here = Object.fromEntries(old.map((p) => [p.id, p])),
          r = addProjects(here, coming, ids());
        for (const [id, p] of Object.entries(here)) expect(r.projects[id]).toBe(p);
        for (const [id, p] of Object.entries(r.projects)) expect(p.id).toBe(id);
        expect(r.added + r.copies + r.same).toBe(coming.length);
      }),
    );
  });
});

it('knows its own files', () => {
  expect(isBackup(JSON.parse(JSON.stringify(makeBackup({ projects: [] }))))).toBe(true);
  for (const o of [null, {}, { kabinet: 1, project: {} }, { kabinetBackup: 1 }, []])
    expect(isBackup(o)).toBe(false);
});

it('asks only when later work would be lost', () => {
  const file = project('a', 'A', { updated: 5 });
  expect(losesWork(undefined, file)).toBe(false);
  expect(losesWork(project('a', 'A', { updated: 9 }), file)).toBe(false);
  expect(losesWork(project('a', 'A', { updated: 4, items: [1] }), file)).toBe(false);
  expect(losesWork(project('a', 'A', { updated: 9, items: [1] }), file)).toBe(true);
});
