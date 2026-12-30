import { describe, expect, it } from 'vitest';
import { localizer } from '../../src/i18n';
import de from '../../src/i18n/de.json';
import en from '../../src/i18n/en.json';

describe('languages', () => {
  it('I18N-1 has the same keys in English and German', () => {
    expect(Object.keys(de).sort()).toEqual(Object.keys(en).sort());
  });

  it('I18N-1 falls back to English', () => {
    expect(localizer('fr').t('scan')).toBe('Scan');
    expect(localizer('de-CH').t('scan')).toBe('Scannen');
    expect(localizer('not a language').t('scan')).toBe('Scan');
  });

  it('I18N-2 formats numbers, plurals and relative times', () => {
    const i18n = localizer('de');
    expect(i18n.plural('problem_battery', 1)).toBe('1 Batterie schwach');
    expect(i18n.plural('problem_battery', 2)).toBe('2 Batterien schwach');
    expect(i18n.plural('partial', 2, { names: i18n.list(['A', 'B']) })).toContain('A und B haben');
    expect(i18n.percent(18)).toMatch(/18\s%/);
    expect(i18n.number(5)).toBe('5');
    const now = 10 * 86_400_000;
    const en = localizer('en');
    expect(en.relative(now + 5000, now)).toBe('now');
    expect(en.relative(now - 5 * 60_000, now)).toContain('min');
    expect(en.relative(now - 3 * 3_600_000, now)).toContain('hr');
    expect(en.relative(now - 2 * 86_400_000, now)).toContain('days');
    expect(en.t('expand', {})).toBe('Expand {name}');
  });

  it("I18N-2 follows the user's 12 or 24 hour setting", () => {
    const time = Date.UTC(2026, 11, 28, 15);
    expect(localizer('en', '12').dateTime(time)).toMatch(/[AP]M/);
    expect(localizer('en', '24').dateTime(time)).not.toMatch(/[AP]M/);
    expect(localizer('de', 'language').dateTime(time)).toContain('Dez');
  });

  it('I18N-2 keeps the hours of the user without a translation', () => {
    const afternoon = new Date(2026, 0, 15, 13, 34).getTime();
    expect(localizer('fr').dateTime(afternoon)).toContain('13:34');
    expect(localizer('fr', '12').dateTime(afternoon)).toMatch(/01:34\sPM/);
    expect(localizer('en-US').dateTime(afternoon)).toMatch(/01:34\sPM/);
  });
});
