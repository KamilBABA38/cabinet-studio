import { describe, expect, it } from 'vitest';
import { effort, howFine } from './effort.js';

describe('the light on the device of a customer', () => {
  it('is finer on a computer than on a phone', () => {
    const [computer, phone] = [howFine('NVIDIA GeForce', false), howFine('Adreno 740', true)];
    expect(phone.fine).toBeLessThan(computer.fine);
    expect(phone.turns).toBeLessThan(computer.turns);
  });
  it('is left out where there is no graphics card', () => {
    for (const name of [
      '',
      'ANGLE (Google, SwiftShader driver)',
      'llvmpipe',
      'Basic Render Driver',
    ])
      expect(howFine(name, false)).toBeNull();
  });
});

describe('the photo when a customer stands still', () => {
  it('has the shape of the screen, and never more dots than there are', () => {
    for (const [w, h, dpr, touch] of [
      [1600, 900, 1, false],
      [2560, 1440, 2, false],
      [390, 844, 3, true],
      [360, 640, 1, true],
    ]) {
      const q = effort(w, h, dpr, touch);
      expect(q.w / q.h).toBeCloseTo(w / h, 1);
      expect(q.w).toBeLessThanOrEqual(w * dpr);
      expect(q.w * q.h).toBeLessThan(touch ? 0.82e6 : 2.2e6);
    }
  });
});
