import { afterEach, describe, expect, it, vi } from 'vitest';
import { guess, localReader, marksOf, pageOf, request } from './planlocal.js';

const said = (status, body) => {
  try {
    pageOf(status, body);
  } catch (e) {
    return e.message;
  }
  return 'fine';
};

describe('several pages', () => {
  afterEach(() => vi.unstubAllGlobals());
  const good = {
      room: [100, 100, 900, 900],
      texts: [{ t: "12'", b: [480, 60, 520, 80] }],
      boxes: [],
    },
    page = (n) => ({ page: n, w: 800, h: 600, data: `page ${n}` }),
    answer = (status, body) => ({ status, json: () => Promise.resolve(body) }),
    read = (fails) => {
      const asked = [];
      vi.stubGlobal('fetch', (_, { body }) => {
        const [image] = JSON.parse(body).messages[0].images;
        asked.push(image);
        return Promise.resolve(
          image === fails
            ? answer(200, { done_reason: 'length' })
            : answer(200, { message: { content: JSON.stringify(good) } }),
        );
      });
      const done = localReader.read({
        images: [page(1), page(2)],
        pages: 2,
        plan: 2,
        find: () => [null, null],
        signal: new AbortController().signal,
      });
      return { asked, done };
    };
  it('reads the plan first, and keeps it when another page fails', async () => {
    const { asked, done } = read('page 1'),
      { plan } = await done;
    expect(asked).toEqual(['page 2', 'page 1']);
    expect(plan.doubts.map((d) => d.text).join(' ')).toContain('Page 1 could not be read');
    expect(plan.walls).toHaveLength(4);
  });
  it('stops when the plan itself cannot be read', async () => {
    const { asked, done } = read('page 2');
    await expect(done).rejects.toThrow('too much on one page');
    expect(asked).toEqual(['page 2']);
  });
});

describe('the free reader', () => {
  it('needs no key and costs nothing', () => {
    expect(localReader.key).toBeNull();
    const b = localReader.before([{ page: 1 }, { page: 1, part: 'top left' }, { page: 2 }]);
    expect(b.cost).toBeNull();
    expect(b.lines.join(' ')).toContain('there are 2 pages');
  });
  it('asks for one page in a fixed shape and gives the memory back', () => {
    const r = request('AAAA');
    expect(r.messages[0].images).toEqual(['AAAA']);
    expect(r.format.required).toEqual(['room', 'texts', 'boxes']);
    expect(r.keep_alive).toBe('30s');
    /* the writing is known already */
    expect(request('AAAA', true).format.required).toEqual(['room', 'boxes']);
  });
  it('gives the short answer its full shape, and never breaks on a strange one', () => {
    expect(
      marksOf({
        room: [1, 2, 3, 4],
        texts: [{ t: 'B24', b: [5, 6, 7, 8] }],
        boxes: [[1, 1, 2, 2]],
      }),
    ).toEqual({
      room: [1, 2, 3, 4],
      texts: [{ text: 'B24', bbox_2d: [5, 6, 7, 8] }],
      boxes: [{ text: '', bbox_2d: [1, 1, 2, 2] }],
    });
    expect(marksOf({ texts: [null], boxes: 'no' }).texts).toHaveLength(1);
    const own = [{ text: 'W3030', bbox_2d: [0, 0, 1, 1] }];
    expect(marksOf({ texts: [], boxes: [] }, own).texts).toBe(own);
  });
  it('shows a percentage that only goes up and never says ready too early', () => {
    let last = -1;
    for (let ms = 0; ms < 600_000; ms += 1000) {
      const now = guess(ms, 90_000);
      expect(now).toBeGreaterThanOrEqual(last);
      expect(now).toBeLessThan(1);
      last = now;
    }
    expect(guess(45_000, 90_000)).toBeCloseTo(0.5);
  });
  it('says in plain words what to do', () => {
    expect(said(502, null)).toContain('Open Ollama');
    expect(said(404, { error: 'model not found' })).toContain('ollama pull');
    expect(said(500, { error: 'model requires more system memory' })).toContain('free memory');
    expect(said(500, null)).toContain('sharper picture');
    expect(said(200, { done_reason: 'length' })).toContain('too much on one page');
    expect(said(200, { message: { content: '{"room":' } })).toContain('not usable');
    expect(said(200, { message: { content: 'null' } })).toContain('not usable');
    expect(said(200, { message: { content: '{"room":[]}' } })).toBe('fine');
  });
});
