/** The bar above the demo card. Its links only set URL parameters; `?bar=0` hides it. */
const REPOSITORY = 'https://github.com/tooltonix/ha-zigbee-tree-card';

const TEXT = {
  en: {
    intro: 'Demo: all devices and values are invented.',
    theme: 'Theme',
    light: 'Light',
    dark: 'Dark',
    language: 'Language',
    source: 'Source on GitHub',
  },
  de: {
    intro: 'Demo: Alle Geräte und Werte sind erfunden.',
    theme: 'Design',
    light: 'Hell',
    dark: 'Dunkel',
    language: 'Sprache',
    source: 'Quellcode auf GitHub',
  },
};

const params = new URLSearchParams(location.search);
const language = params.get('lang') === 'de' ? 'de' : 'en';
const theme = params.get('theme') === 'dark' ? 'dark' : 'light';
const text = TEXT[language];

function link(label: string, href: string): HTMLAnchorElement {
  const anchor = document.createElement('a');
  anchor.href = href;
  anchor.textContent = label;
  return anchor;
}

function choice(name: string, key: string, current: string, options: [string, string][]) {
  const group = document.createElement('div');
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', name);
  group.append(`${name}:`);
  for (const [value, label] of options) {
    const next = new URLSearchParams(params);
    next.set(key, value);
    const anchor = link(label, `?${next}`);
    if (value === current) anchor.setAttribute('aria-current', 'true');
    group.append(anchor);
  }
  return group;
}

const bar = document.getElementById('bar') as HTMLElement;
if (params.get('bar') === '0') {
  bar.hidden = true;
} else {
  const intro = document.createElement('p');
  intro.textContent = text.intro;
  const nav = document.createElement('nav');
  nav.append(
    choice(text.theme, 'theme', theme, [
      ['light', text.light],
      ['dark', text.dark],
    ]),
    choice(text.language, 'lang', language, [
      ['en', 'English'],
      ['de', 'Deutsch'],
    ]),
    link(text.source, REPOSITORY),
  );
  bar.append(intro, nav);
}
