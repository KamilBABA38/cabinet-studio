import { describe, expect, it } from 'vitest';
import { wheelClicks } from './wheelclick.js';

/* Presses as [time, x, y, x at the end]; returns which of them ended a double-click */
const run = (presses) => {
  const w = wheelClicks({ time: 500, move: 6 });
  return presses.map(([t, x, y, end = x]) => {
    w.down(t, x, y);
    return w.up(end, y);
  });
};

describe('two presses of the wheel', () => {
  it('counts two quick presses in one place, also with a slightly unsteady hand', () => {
    expect(
      run([
        [1000, 50, 50],
        [1250, 50, 50],
      ]),
    ).toEqual([false, true]);
    expect(
      run([
        [1000, 50, 50, 53],
        [1500, 54, 53, 51],
      ]),
    ).toEqual([false, true]);
  });

  it('ignores one press, slow presses and presses far apart', () => {
    expect(run([[1000, 50, 50]])).toEqual([false]);
    expect(
      run([
        [1000, 50, 50],
        [1501, 50, 50],
      ]),
    ).toEqual([false, false]);
    expect(
      run([
        [1000, 50, 50],
        [1200, 60, 50],
      ]),
    ).toEqual([false, false]);
  });

  it('ignores a drag, whether it comes first or second', () => {
    expect(
      run([
        [1000, 50, 50, 90],
        [1200, 50, 50],
      ]),
    ).toEqual([false, false]);
    expect(
      run([
        [1000, 50, 50],
        [1200, 50, 50, 90],
      ]),
    ).toEqual([false, false]);
  });

  it('counts a press after a failed pair as a new first press', () => {
    expect(
      run([
        [1000, 50, 50],
        [2000, 50, 50],
        [2200, 50, 50],
      ]),
    ).toEqual([false, false, true]);
  });

  it('needs four presses for two double-clicks', () => {
    const t = [1000, 1100, 1200, 1300].map((n) => [n, 50, 50]);
    expect(run(t)).toEqual([false, true, false, true]);
  });

  it('starts again when another button is pressed in between', () => {
    const w = wheelClicks();
    w.down(1000, 50, 50);
    w.up(50, 50);
    w.reset();
    w.down(1200, 50, 50);
    expect(w.up(50, 50)).toBe(false);
  });
});
