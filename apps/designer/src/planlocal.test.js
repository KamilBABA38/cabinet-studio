import { describe, expect, it } from 'vitest';
import { localReader, pageOf, request } from './planlocal.js';

const said = (status, body) => {
  try {
    pageOf(status, body);
  } catch (e) {
    return e.message;
  }
  return 'fine';
};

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
