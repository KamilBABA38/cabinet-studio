import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { checkFiles, findPrivate, privateTexts } from './check-private-data.js';

/* All prices and names here are invented. */
const prices = 'B24|901.11|902.22|903.33|904.44||25\r\nTK8|||||77.77|\r\nTUK||||||\r\n';
const project = { id: 'q1w2e3r4', name: 'Sample kitchen', client: 'Örnek Müşteri', items: [] };
const projects = JSON.stringify({
  'kd.projects': JSON.stringify({ q1w2e3r4: project }),
  'kd.catalogs': JSON.stringify([
    {
      id: 'linecraft',
      items: [
        { code: 'B24', name: 'Base cabinet', price: null, prices: { SW: 901.11, SD: 902.22 } },
        { code: 'TUK', name: 'Touch up kit', price: null },
      ],
    },
  ]),
  'kd.settings': JSON.stringify({ lang: 'en', company: 'Invented Kitchens', phone: '' }),
  'kd.last': '"q1w2e3r4"',
});
const texts = privateTexts(projects);
const find = (text) => findPrivate(Buffer.from(text), texts);

describe('private data check', () => {
  it.each([
    ['prices from saved data', '{code:"B24",prices:{SW:901.11,SD:902.22}}'],
    ['the projects file in code', `const a=${JSON.stringify(projects)}`],
    ['the projects file as an object', `const a=JSON.parse(${JSON.stringify(projects)})`],
    ['one project', JSON.stringify(project)],
    ['a project id', 'open("q1w2e3r4")'],
    ['the company name', 'Invented Kitchens'],
  ])('finds %s', (_name, text) => {
    expect(find(text)).not.toEqual([]);
  });

  it('accepts the public catalog and sample', () => {
    expect(
      find('a("B24","Base cabinet",24);a("TUK");P=blank("Sample kitchen");"TUK||||||"'),
    ).toEqual([]);
  });

  it('accepts the price list, which is part of the app', () => {
    expect(find(JSON.stringify(prices))).toEqual([]);
  });

  it('never names a price or a customer', () => {
    const names = texts.map(({ name }) => name).join();
    expect(names).not.toMatch(/90\d|77|Müşteri|Invented|q1w2/);
  });

  describe('on files', () => {
    let folder;
    beforeAll(() => {
      folder = mkdtempSync(join(tmpdir(), 'private-check-'));
    });
    afterAll(() => {
      rmSync(folder, { recursive: true });
    });

    it('passes a clean folder, and fails when one file has a project', () => {
      writeFileSync(join(folder, 'clean.js'), 'B24');
      expect(checkFiles([folder], texts)).toBe(1);
      writeFileSync(join(folder, 'program.exe'), `\0\xff${JSON.stringify(project)}\0`);
      expect(() => checkFiles([folder], texts)).toThrow('program.exe');
    });

    it('fails on the private files themselves, and on nothing at all', () => {
      const file = join(folder, 'projects.json');
      writeFileSync(file, '');
      expect(() => checkFiles([file], [])).toThrow('private file');
      expect(() => checkFiles([], texts)).toThrow('nothing to check');
    });
  });
});
