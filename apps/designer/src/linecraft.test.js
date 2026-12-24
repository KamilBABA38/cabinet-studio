import { describe, expect, it } from 'vitest';
import { lineCraftItems } from './linecraft.js';

describe('LineCraft catalog', () => {
  const items = lineCraftItems();

  it('has 220 items with unique codes', () => {
    expect(items).toHaveLength(220);
    expect(new Set(items.map((item) => item.code)).size).toBe(220);
  });

  it('gives every cabinet a real size', () => {
    for (const item of items.filter(({ type }) => type !== 'accessory')) {
      expect(Math.min(item.w, item.h, item.d), item.code).toBeGreaterThan(0);
    }
  });

  it.each([
    ['B24', 'base', 24, 34.5, 24],
    ['W3630', 'wall', 36, 30, 12],
    ['PC1884', 'tall', 18, 84, 24],
    ['LSB36', 'corner', 36, 34.5, 36],
  ])('knows %s', (code, type, w, h, d) => {
    expect(items.find((item) => item.code === code)).toMatchObject({ type, w, h, d });
  });
});
