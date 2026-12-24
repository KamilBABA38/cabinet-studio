import { describe, expect, it } from 'vitest';
import { latestTag, nextVersion, releaseNotes } from './prepare-release.js';

describe('version of a release', () => {
  it('starts with the version in package.json', () => {
    expect(nextVersion('0.2.0', [])).toBe('0.2.0');
    expect(nextVersion('0.2.0', ['', 'v-old', 'vacation'])).toBe('0.2.0');
  });

  it('goes up by one at every release', () => {
    expect(nextVersion('0.2.0', ['v0.2.0'])).toBe('0.2.1');
    expect(nextVersion('0.2.0', ['v0.2.9', 'v0.2.10', 'v0.2.2'])).toBe('0.2.11');
  });

  it('follows a bigger step made in package.json', () => {
    expect(nextVersion('1.0.0', ['v0.2.7'])).toBe('1.0.0');
    expect(nextVersion('1.0.0', ['v0.2.7', 'v1.0.0'])).toBe('1.0.1');
  });

  it('never goes back below a release', () => {
    expect(nextVersion('0.1.0', ['v0.2.7'])).toBe('0.2.8');
  });

  it('refuses something that is not a version', () => {
    expect(() => nextVersion('next', [])).toThrow('Not a version');
  });

  it('finds the newest release by number, not by spelling', () => {
    expect(latestTag(['v0.9.0', 'v0.10.0', 'v0.2.0'])).toBe('v0.10.0');
    expect(latestTag([''])).toBeUndefined();
  });
});

describe('release notes', () => {
  it('lists the changes without merges', () => {
    const notes = releaseNotes(['Add dark mode', "Merge branch 'x'", 'Fix walls', '']);
    expect(notes).toContain('- Add dark mode\n- Fix walls\n');
    expect(notes).not.toContain('Merge');
  });

  it('is never empty', () => {
    expect(releaseNotes([''])).toContain('- Rebuilt without changes');
  });
});
