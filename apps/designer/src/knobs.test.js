import { describe, expect, it } from 'vitest';
import { knobAt, knobY } from './knobs.js';
import { readShared, shareable } from './links/share.js';

describe('the handles of doors', () => {
  it('are up on a wall cabinet that stands near the floor, and down on one that hangs', () => {
    expect(knobAt({ z: 4.5 }, 'bot', 30)).toBe('top');
    expect(knobAt({ z: 54 }, 'bot', 30)).toBe('bot');
    expect(knobAt({ z: 0 }, 'top', 28)).toBe('top');
    /* the upper doors of a tall cabinet, and a picture in the library, which has no place */
    expect(knobAt({ z: 0 }, 'bot', 84)).toBe('bot');
    expect(knobAt({}, 'bot', 30)).toBe('bot');
  });
  it('are where the user wants them', () => {
    expect(knobAt({ z: 4.5, knob: 'bot' }, 'bot', 30)).toBe('bot');
    expect(knobAt({ z: 54, knob: 'mid' }, 'bot', 30)).toBe('mid');
    expect(knobAt({ z: 54, knob: '' }, 'bot', 30)).toBe('bot');
    expect(knobAt({ z: 54, knob: 'toString' }, 'bot', 30)).toBe('bot');
  });
  it('keep their distance from the end of the door', () => {
    expect(knobY('top', 4, 30, 5, 3)).toBe(28.5);
    expect(knobY('bot', 4, 30, 5, 3)).toBe(9.5);
    expect(knobY('mid', 4, 30, 5, 3)).toBe(19);
  });
  it('are the same in the link for a customer', () => {
    const i = { id: 'a', src: 'cab', type: 'wall', code: 'W3030', w: 30, h: 30, d: 12, x: 0, y: 0 },
      P = { room: { w: 9, d: 9, h: 96 }, walls: [], style: {}, opts: {} },
      sent = shareable({ ...P, items: [{ ...i, z: 54, rot: 0, knob: 'mid' }] }, []);
    expect(readShared(JSON.parse(JSON.stringify(sent))).items[0].knob).toBe('mid');
  });
});
