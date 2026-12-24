import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { cover, deckOf, inside, linesOf, SCREEN, wallSlides } from './deck.js';
import { clean, H, parts, pptx, W } from './pptx.js';
import { textsOf, unzip, wellFormed } from './slides.testkit.js';
import { crc32, zip } from './zip.js';

const DATE = new Date(2026, 6, 14, 9, 30),
  PNG = 'data:image/png;base64,iVBORw0KGgo=',
  JPG = (n) => `data:image/jpeg;base64,${btoa(`picture ${n}`)}`,
  read = (data) => (typeof data === 'string' ? data : new TextDecoder().decode(data));

/* Every money amount is one that is found nowhere else */
const facts = (more) => ({
  name: 'Oak kitchen',
  customer: 'Maria Example',
  day: 'July 14, 2026',
  company: 'Oak & Stone',
  phone: '555-0199',
  logo: { src: PNG, w: 600, h: 150 },
  cover: { src: JPG(1), w: 1920, h: 1080 },
  pictures: [
    { name: 'Render 1', src: JPG(1), w: 1920, h: 1080 },
    { name: 'View 1', src: JPG(2), w: 2000, h: 1002 },
  ],
  plan: { src: PNG, w: 240, h: 220 },
  walls: ['A', 'B', 'C'].map((n) => ({ name: `Wall ${n}`, src: JPG(n), w: 130, h: 135 })),
  finishes: [
    { part: 'Cabinet color', name: 'Shaker White', color: '#f4f5f6' },
    { part: 'Countertop', name: 'Marble', detail: '1 1/2" thick, eased edge', src: JPG('m') },
  ],
  cabinets: [
    { nums: '1, 2', code: 'B24', name: 'Base cabinet', style: '', size: '24" × 34 1/2"', qty: 2 },
  ],
  totals: [
    ['Products', '$4,321.09'],
    ['Total', '$5,432.10'],
  ],
  ...more,
});
const ALL = { plan: true, walls: true, finishes: true, cabinets: true, total: true };
const file = (f, picks) =>
  Object.fromEntries(
    parts({
      title: f.name,
      author: f.company,
      footer: f.name,
      date: DATE,
      slides: deckOf(f, picks),
    }).map((p) => [p.name, read(p.data)]),
  );
const slidesIn = (files) =>
  Object.keys(files)
    .filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
    .sort((a, b) => parseInt(a.slice(16)) - parseInt(b.slice(16)))
    .map((n) => files[n]);

describe('zip', () => {
  it('knows the check number of the format', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });
  it('gives every file back as it was', async () => {
    await fc.assert(
      fc.property(
        fc.uniqueArray(fc.tuple(fc.stringMatching(/^[a-z/]{1,12}$/), fc.uint8Array()), {
          selector: (f) => f[0],
        }),
        (list) => {
          const back = unzip(
            zip(
              list.map(([name, data]) => ({ name, data })),
              DATE,
            ),
          );
          expect(Object.keys(back)).toEqual(list.map((f) => f[0]));
          for (const [name, data] of list) {
            expect([...back[name].data]).toEqual([...data]);
            expect(back[name].crc).toBe(crc32(data));
          }
        },
      ),
    );
  });
});

describe('the PowerPoint file', () => {
  it('has the slides in their order', () => {
    const titles = slidesIn(file(facts(), ALL)).map((x) =>
      textsOf(x.match(/<p:ph type="(?:ctrT|t)itle"\/>.*?<\/p:sp>/)[0]).join(),
    );
    expect(titles).toEqual([
      'Oak kitchen',
      'Render 1',
      'View 1',
      'Floor plan',
      'Wall A and Wall B',
      'Wall C',
      'Finishes',
      'Cabinet list',
      'Price',
    ]);
  });

  it('leaves out what is not ticked', () => {
    const files = file(facts(), { finishes: true });
    expect(slidesIn(files)).toHaveLength(4);
    expect(slidesIn(files).flatMap(textsOf)).not.toContain('Floor plan');
  });

  it('has no price in any of its files unless that is ticked', () => {
    const money = /\$|4,?321|5,?432/;
    for (const total of [false, undefined, 'yes', 1]) {
      const files = file(facts(), { ...ALL, total });
      for (const [name, data] of Object.entries(files)) {
        expect(data, name).not.toMatch(money);
        expect(data, name).not.toContain('Price');
      }
    }
    expect(slidesIn(file(facts(), ALL)).filter((x) => money.test(x))).toHaveLength(1);
  });

  it('names every part, and every link leads to one', () => {
    const files = file(facts(), ALL),
      types = files['[Content_Types].xml'];
    for (const name of Object.keys(files)) {
      const known =
        types.includes(`PartName="/${name}"`) || /\.(rels|png|jpeg)$|^\[Content/.test(name);
      expect(known, name).toBe(true);
    }
    for (const [, name] of types.matchAll(/PartName="\/([^"]+)"/g))
      expect(files, name).toHaveProperty([name]);
    for (const [name, xml] of Object.entries(files)) {
      if (!name.endsWith('.rels')) continue;
      const base = `http://x/${name.replace(/_rels\/[^/]+$/, '')}`;
      for (const [, to] of xml.matchAll(/Target="([^"]+)"/g))
        expect(files, `${name}: ${to}`).toHaveProperty([new URL(to, base).pathname.slice(1)]);
      /* and every link that a slide uses is there */
      const owner = files[name.replace('_rels/', '').replace(/\.rels$/, '')] ?? '';
      for (const [, id] of owner.matchAll(/r:(?:embed|id)="([^"]+)"/g))
        expect(xml, `${name}: ${id}`).toContain(`Id="${id}"`);
    }
  });

  it('keeps a picture that is on two slides only once', () => {
    const names = Object.keys(file(facts(), {})).filter((n) => n.startsWith('ppt/media/'));
    expect(names).toEqual([
      'ppt/media/image1.jpeg',
      'ppt/media/image2.png',
      'ppt/media/image3.jpeg',
    ]);
  });

  it('gives every shape on a slide its own number', () => {
    for (const x of slidesIn(file(facts(), ALL))) {
      const ids = [...x.matchAll(/<p:cNvPr id="(\d+)"/g)].map((m) => m[1]);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it('has the finishes as a table and drawings as pictures with a description', () => {
    const slides = slidesIn(file(facts(), ALL)),
      table = slides.find((x) => x.includes('Countertop'));
    expect(table.match(/<a:tr /g)).toHaveLength(2);
    expect(table).toContain('<a:srgbClr val="F4F5F6"/>');
    expect(table).toContain('<a:blipFill>');
    expect(textsOf(table)).toEqual([
      'Finishes',
      'Cabinet color',
      'Shaker White',
      'Countertop',
      'Marble',
      '1 1/2" thick, eased edge',
    ]);
    expect(slides.find((x) => textsOf(x).includes('Floor plan'))).toMatch(
      /<p:pic>.*descr="The floor plan/,
    );
  });

  it('is good XML whatever the user typed, and shows it', async () => {
    const typed = fc.string({ unit: 'binary', maxLength: 60 });
    await fc.assert(
      fc.property(typed, typed, typed, (name, customer, code) => {
        const files = file(
          facts({ name, customer, cabinets: [{ ...facts().cabinets[0], code }] }),
          ALL,
        );
        for (const [part, xml] of Object.entries(files))
          if (/xml|rels/.test(part)) {
            expect(wellFormed(xml), part).toBe(true);
            expect(clean(xml)).toBe(xml);
          }
      }),
    );
    const files = file(facts({ customer: 'A <b>&"\u0001\ud800 Ünal' }), {});
    expect(textsOf(files['ppt/slides/slide1.xml'])).toContain('A <b>&"\ufffd Ünal');
  });

  it('can be made without a picture, a company, a customer or a logo', () => {
    const files = file({ name: '', day: 'July 14, 2026', cover: null, logo: null }, ALL);
    expect(slidesIn(files)).toHaveLength(1);
    expect(textsOf(slidesIn(files)[0])).toEqual(['Kitchen', 'July 14, 2026']);
  });

  it('does not take other kinds of pictures', () => {
    const webp = { src: 'data:image/webp;base64,AAAA', w: 1, h: 1 };
    expect(() => file(facts({ cover: webp }), {})).toThrow('Only PNG and JPEG');
  });

  it('is one zip file that starts with the list of its parts', () => {
    const back = unzip(pptx({ title: 'x', author: '', date: DATE, slides: deckOf(facts(), ALL) }));
    expect(Object.keys(back)[0]).toBe('[Content_Types].xml');
    expect(read(back['ppt/media/image1.jpeg'].data)).toBe('picture 1');
    expect(read(back['docProps/core.xml'].data)).toContain('<dc:title>x</dc:title>');
  });
});

describe('places on a slide', () => {
  const size = fc.record({
    w: fc.double({ min: 40, max: 900, noNaN: true }),
    h: fc.double({ min: 40, max: 900, noNaN: true }),
  });

  it('keeps everything on the slide and every drawing in its shape', async () => {
    await fc.assert(
      fc.property(size, fc.array(size, { maxLength: 7 }), (plan, walls) => {
        const f = facts({
          plan: { src: PNG, ...plan },
          walls: walls.map((w, n) => ({ ...w, name: `Wall ${n}`, src: PNG })),
          pictures: walls.map((w, n) => ({ ...w, name: `View ${n}`, src: PNG })),
        });
        for (const { shapes } of deckOf(f, ALL))
          for (const s of shapes) {
            const [x, y, w, h] =
              s.is === 'table'
                ? [s.x, s.y, s.cols.reduce((a, c) => a + c), s.rows.reduce((a, r) => a + r.h, 0)]
                : (s.box ?? [0, 0, 0, 0]);
            expect(Math.min(x, y)).toBeGreaterThanOrEqual(0);
            expect(x + w).toBeLessThanOrEqual(W + 1e-6);
            expect(y + h).toBeLessThanOrEqual(H);
          }
        const drawn = wallSlides(f.walls).flatMap((s) =>
          s.shapes.filter((q) => q.is === 'picture'),
        );
        expect(drawn.map((p) => p.name)).toEqual(f.walls.map((w) => w.name));
        drawn.forEach((p, n) => {
          expect(p.box[2] / p.box[3]).toBeCloseTo(walls[n].w / walls[n].h, 6);
        });
      }),
    );
  });

  it('puts two short walls on a slide on one floor line, and a long one alone', () => {
    const wall = (w, h) => ({ name: `W${w}`, src: PNG, w, h }),
      [both, ...rest] = wallSlides([wall(120, 135), wall(150, 125), wall(320, 135), wall(90, 135)]),
      [a, b] = both.shapes.filter((s) => s.is === 'picture').map((s) => s.box);
    expect(a[1] + a[3]).toBeCloseTo(b[1] + b[3], 9);
    expect(a[2] / 120).toBeCloseTo(b[2] / 150, 9);
    expect(rest.map((s) => s.shapes.filter((q) => q.is === 'picture').length)).toEqual([1, 1]);
  });

  it('cuts a picture only as much as its place needs', () => {
    expect(cover({ w: 200, h: 100 }, [2, 1])).toEqual([0, 0, 0, 0]);
    expect(cover({ w: 400, h: 100 }, [2, 1])).toEqual([0.25, 0, 0.25, 0]);
    expect(inside({ w: 100, h: 100 }, [1, 1, 4, 2])).toEqual([2, 1, 2, 2]);
    /* a tall picture is shown whole instead */
    const [, tall] = deckOf(facts({ pictures: [{ name: 'T', src: PNG, w: 500, h: 900 }] }), {});
    expect(tall.shapes[1].crop).toBeUndefined();
    expect(tall.shapes[1].box[3]).toBeLessThan(SCREEN[1]);
  });

  it('goes on with a long list on the next slide, with its heading', () => {
    const cabinets = Array.from({ length: 40 }, (_, n) => ({
        nums: String(n + 1),
        code: `C${n}`,
        name: n % 5 ? 'Base cabinet' : 'A cabinet with a long description '.repeat(3),
        style: 'Shaker White (SW)',
        size: '24" × 34 1/2" × 24"',
        qty: 1,
      })),
      slides = deckOf(facts({ pictures: [], cabinets }), { cabinets: true }).slice(1),
      codes = slides.flatMap((s) => s.shapes[1].rows.slice(1).map((r) => r.cells[1].lines[0].text));
    expect(slides.length).toBeGreaterThan(2);
    expect(codes).toEqual(cabinets.map((c) => c.code));
    for (const s of slides) expect(s.shapes[1].rows[0].cells[1].lines[0].text).toBe('Code');
  });

  it('counts the lines of a text', () => {
    expect(linesOf('', 12, 2)).toBe(1);
    expect(linesOf('B24', 12, 2)).toBe(1);
    expect(linesOf('one two three four five six seven', 12, 1)).toBe(4);
    expect(linesOf('x'.repeat(100), 12, 1)).toBe(10);
  });
});
