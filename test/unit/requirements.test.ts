import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string): string => readFileSync(path, 'utf8');
const files = (folder: string, end: string): string[] =>
  readdirSync(folder, { recursive: true, encoding: 'utf8' })
    .filter((name) => name.endsWith(end))
    .map((name) => `${folder}/${name}`);

/** Rows of the tables in the specification: | A11Y-1 | done | … */
const requirements = [
  ...read('docs/spec.md').matchAll(/^\| ((?:A11Y|USE|THEME)-\d+) \| (\w+) \|/gm),
].map(([, id = '', status = '']) => ({ id, status }));
const titles = ['test', 'a11y', 'e2e']
  .flatMap((folder) => files(folder, '.ts'))
  .flatMap((file) => [...read(file).matchAll(/(?:test|it|describe)\(\s*(['"`])(.*?)\1/gs)])
  .map(([, , title = '']) => title)
  .join('\n');
const report = read('docs/accessibility.md');
const names = (text: string, id: string): boolean => new RegExp(`\\b${id}\\b`).test(text);

describe('requirements for accessibility, usability and themes', () => {
  it('finds the requirements and their tests', () => {
    expect(requirements.length).toBeGreaterThan(30);
    expect(titles).toContain('A11Y-1');
  });

  it('has a test for everything that is done', () => {
    const done = requirements.filter(({ status }) => status === 'done');
    expect(done.filter(({ id }) => !names(titles, id))).toEqual([]);
  });

  it('names everything that is not done as a gap', () => {
    const open = requirements.filter(({ status }) => status !== 'done');
    expect(open.filter(({ id }) => !names(report, id))).toEqual([]);
  });
});

describe('look', () => {
  const sources = files('src', '.ts').map((file) => ({ file, text: read(file) }));

  it('USE-1 THEME-1 takes every colour from the theme', () => {
    const fixed = sources.flatMap(({ file, text }) =>
      text
        .split('\n')
        // Allowed: the fallback of a theme variable, a colour made from one, and the shade behind
        // dialogs.
        .map((line) => line.replace(/var\(--[\w-]+, #[0-9a-f]{3,8}\)/g, ''))
        .map((line) => line.replace(/rgb\(from (?:red)? ?r g b \/ 1\)/g, ''))
        .filter((line) => /#[0-9a-f]{3,8}\b(?!\w)|\b(?:rgb|hsl)a?\(/i.test(line))
        .filter((line) => !/^\s*background: rgba?\(0[ ,]+0[ ,]+0/.test(line))
        .map((line) => `${file}: ${line.trim()}`),
    );
    expect(fixed).toEqual([]);
  });

  it('USE-1 uses Material Design Icons only', () => {
    expect(sources.filter(({ text }) => /<(?:svg|img)\b/.test(text))).toEqual([]);
  });
});
