/** Measures what is really on the screen. The functions run in the page. */
import type { Locator, Page } from '@playwright/test';

export interface Contrast {
  what: string;
  ratio: number;
  /** What WCAG asks for. All text counts as small. */
  least: number;
}

/**
 * The contrast of text, icons, bars, connector lines and borders to what is behind them, including
 * the opacity of all parents. Returns the lowest value of each kind. Text is measured here too,
 * because axe skips it on the layered backgrounds of panels and dialogs.
 */
export const contrasts = (card: Locator): Promise<Contrast[]> =>
  card.evaluate((host) => {
    type Colour = [number, number, number, number];
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const pen = canvas.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
    const parse = (css: string): Colour => {
      pen.clearRect(0, 0, 1, 1);
      pen.fillStyle = css;
      pen.fillRect(0, 0, 1, 1);
      const [r = 0, g = 0, b = 0, a = 0] = pen.getImageData(0, 0, 1, 1).data;
      return [r, g, b, a / 255];
    };
    const over = (top: Colour, below: Colour, alpha = top[3]): Colour => [
      top[0] * alpha + below[0] * (1 - alpha),
      top[1] * alpha + below[1] * (1 - alpha),
      top[2] * alpha + below[2] * (1 - alpha),
      1,
    ];
    const luminance = (colour: Colour): number => {
      const [r = 0, g = 0, b = 0] = colour.slice(0, 3).map((value) => {
        const part = value / 255;
        return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const ratio = (one: Colour, two: Colour): number => {
      const [light = 0, dark = 0] = [luminance(one), luminance(two)].sort((a, b) => b - a);
      return (light + 0.05) / (dark + 0.05);
    };
    const parents = (element: Element): Element[] => {
      const path: Element[] = [];
      for (let at: Element | null = element; at; ) {
        path.unshift(at);
        const root = at.getRootNode();
        at = at.parentElement ?? (root instanceof ShadowRoot ? root.host : null);
        // A dialog is on top of the page, with nothing of the card behind it.
        if (path[0] instanceof HTMLDialogElement) at = null;
      }
      return path;
    };
    /** The background: its colour, and on top of it layers that are gradients of a single colour. */
    const fill = (style: CSSStyleDeclaration, below: Colour): Colour => {
      const layers = style.backgroundImage.match(/(?:rgba?|color)\([^)]*\)/g) ?? [];
      // Each layer names its colour twice, and the first layer is on top.
      const colours = layers.filter((_, index) => index % 2 === 0).reverse();
      return [style.backgroundColor, ...colours].reduce(
        (under, css) => over(parse(css), under),
        below,
      );
    };
    /** Colours of `colour` and of what is around it, painted from the page down to the element. */
    const paint = (path: Element[], colour: Colour, below: Colour, own: boolean): Colour[] => {
      const [element, ...rest] = path;
      if (!element) return [over(colour, below), below];
      const style = getComputedStyle(element);
      const filled = rest.length > 0 || own ? fill(style, below) : below;
      const inner = paint(rest, colour, filled, own);
      return inner.map((layer) => over(layer, below, Number(style.opacity)));
    };
    const measure = (element: Element, css: string, own: boolean): number => {
      const [front, back] = paint(parents(element), parse(css), [255, 255, 255, 1], own);
      return ratio(front as Colour, back as Colour);
    };

    const root = host.shadowRoot as ShadowRoot;
    const lowest = new Map<string, { value: number; least: number }>();
    const note = (what: string, value: number, least = 3) =>
      lowest.set(what, { value: Math.min(value, lowest.get(what)?.value ?? 99), least });
    const visible = (element: Element) =>
      element.checkVisibility() && !element.closest(':disabled, [aria-disabled=true]');
    // Behind an open dialog everything is inert.
    const modal = root.querySelector('dialog[open]');
    const all = (selector: string) =>
      [...(modal ?? root).querySelectorAll(selector)].filter(visible);
    const place = (element: Element) => {
      const row = element.closest('.row');
      if (row) return row.matches('.faded, .dim') ? 'in a faded row' : 'in a row';
      return `in .${(element.closest('[class]')?.className ?? '').toString().trim()}`;
    };

    for (const element of all('*:not(style, option, .sr, .sr *)')) {
      const field = element.matches('input, select');
      const text = [...element.childNodes].some(
        (node) => node instanceof Text && node.data.trim() !== '',
      );
      if (!field && !text) continue;
      const name = `${element.localName}.${element.className.toString().trim()}`;
      note(
        `text ${name} ${place(element)}`,
        measure(element, getComputedStyle(element).color, true),
        4.5,
      );
    }
    for (const icon of all('ha-icon')) {
      const kind = icon.closest('.battery, .icon, .failed, .partial, .chevron') ?? icon;
      const label = `icon ${kind.className.toString().trim() || icon.getAttribute('icon')}`;
      note(`${label} ${place(icon)}`, measure(icon, getComputedStyle(icon).color, true));
    }
    for (const bar of all('.bars i.on')) {
      const { backgroundColor } = getComputedStyle(bar);
      note(
        `bar ${bar.closest('.link')?.className} ${place(bar)}`,
        measure(bar, backgroundColor, false),
      );
    }
    for (const item of all('li.good, li.weak, li.poor')) {
      const line = getComputedStyle(item, '::before');
      if (line.content === 'none' || line.display === 'none') continue;
      note(`connector ${item.className}`, measure(item, line.borderLeftColor, true));
    }
    for (const field of all('input, select')) {
      note(
        `border of ${field.localName}`,
        measure(field, getComputedStyle(field).borderTopColor, true),
      );
    }
    for (const ring of all('.on, .problem[aria-expanded=true]')) {
      const colour = getComputedStyle(ring).boxShadow.match(
        /^(?:rgba?|color|oklab|oklch)\([^)]*\)/,
      );
      if (colour) note(`ring ${ring.className.trim()}`, measure(ring, colour[0], true));
    }
    return [...lowest].map(([what, { value, least }]) => ({
      what,
      ratio: Math.round(value * 100) / 100,
      least,
    }));
  });

/** Text that is cut off, lies on other text, or makes something scroll sideways. */
export const brokenText = (card: Locator): Promise<string[]> =>
  card.evaluate((host) => {
    const root = host.shadowRoot as ShadowRoot;
    const modal = root.querySelector('dialog[open]');
    const found = new Set<string>();
    const page = document.scrollingElement as Element;
    if (page.scrollWidth > page.clientWidth) found.add('the page scrolls sideways');

    interface Line {
      text: string;
      box: DOMRect;
      owner: Element;
    }
    const lines: Line[] = [];
    /** Without what a scrolling parent hides. */
    const visiblePart = (box: DOMRect, owner: Element): DOMRect | null => {
      for (let at: Element | null = owner; at; at = at.parentElement) {
        if (getComputedStyle(at).overflowY !== 'auto') continue;
        const frame = at.getBoundingClientRect();
        if (box.top < frame.top - 1 || box.bottom > frame.bottom + 1) return null;
      }
      return box;
    };
    const walker = document.createTreeWalker(modal ?? root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const owner = node.parentElement as Element;
      const text = node.textContent?.trim().replace(/\s+/g, ' ').slice(0, 40) ?? '';
      if (!text || !owner.checkVisibility() || owner.closest('.sr, style, option')) continue;
      // Without `modal`, a closed dialog is not rendered, so it is skipped above.
      const range = document.createRange();
      range.selectNodeContents(node);
      const label = owner.closest('.label');
      const limit = label?.getBoundingClientRect();
      for (const box of range.getClientRects()) {
        // Lines after the "…" of a long name are not visible.
        if (limit && box.top + box.height / 2 > limit.bottom) continue;
        const seen = visiblePart(box, owner);
        if (seen) lines.push({ text, box: seen, owner });
      }
      for (let at: Element | null = owner; at && at !== host; at = at.parentElement) {
        const style = getComputedStyle(at);
        const cuts = style.overflowX !== 'visible' && !at.matches('.label');
        const inline = style.display.startsWith('inline') || style.display === 'contents';
        if (cuts && !inline && at.scrollWidth > at.clientWidth + 1)
          found.add(`cut off or scrolls sideways: "${text}" in ${at.localName}.${at.className}`);
        const box = at.getBoundingClientRect();
        const high = at.scrollHeight > at.clientHeight + 2 && style.overflowY !== 'auto';
        if (cuts && !inline && high && box.height > 0)
          found.add(`cut off at the bottom: "${text}" in ${at.localName}.${at.className}`);
      }
    }
    for (const field of (modal ?? root).querySelectorAll('input, select')) {
      if (!field.checkVisibility()) continue;
      const size = Number.parseFloat(getComputedStyle(field).fontSize);
      if (field.clientHeight < size * 1.1) found.add(`${field.localName} is lower than its text`);
    }
    const bar = modal ? null : root.querySelector('.selection');
    for (const [index, one] of lines.entries()) {
      for (const two of lines.slice(index + 1)) {
        // The bar at the bottom lies on the list on purpose.
        if (bar && bar.contains(one.owner) !== bar.contains(two.owner)) continue;
        // A line that ends with "…" is reported twice: with its whole and with its shortened text.
        if (one.owner === two.owner && Math.abs(one.box.top - two.box.top) < 1) continue;
        const wide = Math.min(one.box.right, two.box.right) - Math.max(one.box.left, two.box.left);
        const high = Math.min(one.box.bottom, two.box.bottom) - Math.max(one.box.top, two.box.top);
        // The box of a line is higher than its letters.
        if (wide > 2 && high > Math.min(one.box.height, two.box.height) * 0.25)
          found.add(`"${one.text}" overlaps "${two.text}"`);
      }
    }
    return [...found];
  });

/** Doubles all text without touching anything else, like a system setting for larger text. */
export const largeText = (card: Locator): Promise<void> =>
  card.evaluate((host) => {
    const root = host.shadowRoot as ShadowRoot;
    const all = [...root.querySelectorAll<HTMLElement>('*')].filter(
      (element) => !element.closest('ha-icon, style'),
    );
    const sizes = all.map((element) => Number.parseFloat(getComputedStyle(element).fontSize));
    all.forEach((element, index) => {
      element.style.fontSize = `${(sizes[index] ?? 0) * 2}px`;
    });
  });

/** The text spacing of WCAG 1.4.12. */
export const wideText = (card: Locator): Promise<void> =>
  card.evaluate((host) => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(`* {
      line-height: 1.5 !important;
      letter-spacing: 0.12em !important;
      word-spacing: 0.16em !important;
    }
    p { margin-bottom: 2em !important; }`);
    const root = host.shadowRoot as ShadowRoot;
    root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
  });

export interface Stop {
  name: string;
  /** Which part of the control is covered or outside the window, if any. */
  hidden: string | null;
  top: number;
  left: number;
}

/** The control with the focus. Null: the focus is outside the card. */
export const focused = (page: Page): Promise<Stop | null> =>
  page.evaluate(() => {
    const root = document.querySelector('zigbee-tree-card')?.shadowRoot;
    const element = root?.activeElement as HTMLElement | null | undefined;
    if (!root || !element) return null;
    const box = element.getBoundingClientRect();
    const name = (element.getAttribute('data-focus') ?? element.className) || element.localName;
    const points = [
      ['top', box.left + box.width / 2, box.top + 2],
      ['middle', box.left + box.width / 2, box.top + box.height / 2],
      ['bottom', box.left + box.width / 2, box.bottom - 3],
    ] as const;
    const hidden = points
      .filter(([, x, y]) => {
        const hit = root.elementFromPoint(x, y);
        return !hit || !(element.contains(hit) || hit.contains(element));
      })
      .map(([part]) => part);
    return { name, hidden: hidden.join(', ') || null, top: box.top + scrollY, left: box.left };
  });

/** Records what live regions say from now on. Read it with `heard`. */
export const listen = (page: Page): Promise<void> =>
  page.evaluate(() => {
    const root = document.querySelector('zigbee-tree-card')?.shadowRoot as ShadowRoot;
    const heard: string[] = [];
    (window as unknown as { heard: string[] }).heard = heard;
    new MutationObserver((changes) => {
      const regions = new Set<Element>();
      for (const { target } of changes) {
        const element = target instanceof Element ? target : target.parentElement;
        const region = element?.closest('[role=status], [role=alert], [aria-live]');
        const modal = root.querySelector('dialog[open]');
        // A closed dialog is not rendered, and everything behind an open one is inert.
        if (region?.checkVisibility() && (!modal || modal.contains(region))) regions.add(region);
      }
      for (const region of regions) {
        const text = region.textContent?.trim().replace(/\s+/g, ' ');
        if (text) heard.push(text);
      }
    }).observe(root, { subtree: true, childList: true, characterData: true });
  });

export const heard = (page: Page): Promise<string[]> =>
  page.evaluate(() => (window as unknown as { heard: string[] }).heard.splice(0));

interface AxNode {
  nodeId: string;
  ignored?: boolean;
  role?: { value: string };
  name?: { value: string };
  description?: { value: string };
  properties?: { name: string; value: { value?: unknown } }[];
  childIds?: string[];
}
const STATES = [
  'level',
  'expanded',
  'pressed',
  'checked',
  'disabled',
  'invalid',
  'hasPopup',
  'modal',
  'live',
];
const PLAIN = [
  'RootWebArea',
  'generic',
  'none',
  'InlineTextBox',
  'StaticText',
  'ListMarker',
  'LineBreak',
  'MenuListPopup',
];

/** The accessibility tree of the browser as indented text: role, name and states. */
export async function accessibilityTree(card: Locator): Promise<string> {
  const session = await card.page().context().newCDPSession(card.page());
  const { nodes } = (await session.send('Accessibility.getFullAXTree')) as { nodes: AxNode[] };
  await session.detach();
  const byId = new Map(nodes.map((node) => [node.nodeId, node]));
  const lines: string[] = [];
  const visit = (id: string, depth: number, parent: string): void => {
    const node = byId.get(id);
    if (!node) return;
    const role = node.role?.value ?? 'none';
    // Some versions of Chromium name a term after its text, which follows anyway.
    const name = role === 'term' ? '' : (node.name?.value.trim().replace(/\s+/g, ' ') ?? '');
    // Text counts only if no control has already said it.
    const text = role === 'StaticText' && name !== '' && !/button|heading|option/.test(parent);
    const shown = !node.ignored && (text || !PLAIN.includes(role));
    if (shown) {
      const states = (node.properties ?? [])
        .filter(
          ({ name, value }) =>
            STATES.includes(name) && ![false, 'false', 'off'].includes(value.value as string),
        )
        .map(({ name, value }) => (value.value === true ? name : `${name}=${value.value}`));
      const description = node.description?.value;
      lines.push(
        [
          `${'  '.repeat(depth)}${text ? 'text' : role}`,
          name && `"${name}"`,
          states.length > 0 && `[${states.join(' ')}]`,
          description && `(${description})`,
        ]
          .filter(Boolean)
          .join(' '),
      );
    }
    for (const child of node.childIds ?? [])
      visit(child, depth + (shown ? 1 : 0), shown ? role : parent);
  };
  if (nodes[0]) visit(nodes[0].nodeId, 0, '');
  // Without the page around the card. An open dialog is all there is, because the rest is inert.
  if (!lines[0]?.startsWith('main')) return `${lines.join('\n')}\n`;
  const inside = lines.slice(1).map((line) => line.slice(2));
  return `${inside.join('\n')}\n`;
}
