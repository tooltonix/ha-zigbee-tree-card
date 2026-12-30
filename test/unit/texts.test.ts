import { describe, expect, it } from 'vitest';
import de from '../../src/i18n/de.json';
import en from '../../src/i18n/en.json';

/** Texts on buttons, chips and in lists of choices. */
const LABELS =
  /^(scan|close|clear|more_info|device_page|next_match|search_filter|problems|(show_devices|filter|problem|all|kind)_.+)$/;

describe.each([
  ['en', en],
  ['de', de],
])('texts in %s', (_language, table) => {
  const texts = Object.entries(table);

  it('USE-7 keeps sentences within 20 words', () => {
    const long = texts
      .flatMap(([, text]) => text.split(/(?<=[.!?:])\s+/))
      .filter((sentence) => sentence.split(/\s+/).length > 20);
    expect(long).toEqual([]);
  });

  it('USE-7 keeps labels of controls within 30 characters', () => {
    const labels = texts.filter(([key]) => LABELS.test(key));
    expect(labels.length).toBeGreaterThan(40);
    expect(labels.filter(([, text]) => text.replace('{count}', '999').length > 30)).toEqual([]);
  });
});
