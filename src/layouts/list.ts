import { css, html, nothing, type TemplateResult } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import type { DeviceData, DeviceKind } from '../ha/device-data';
import type { Localizer } from '../i18n';
import { batteryLevel } from '../model/battery';
import { describeDevice } from '../model/insights';
import { linkBars, linkLevel, type Thresholds } from '../model/link-quality';
import type { MeshNode, MeshTree, TreeNode } from '../model/types';

export interface ListContext {
  i18n: Localizer;
  now: number;
  scannedAt: number | null;
  staleAfter: number;
  thresholds: Thresholds;
  data: ReadonlyMap<string, DeviceData>;
  collapsed: ReadonlySet<string>;
  selected: string | null;
  /** The selected device and its way to the coordinator. Null: nothing is selected. */
  path: ReadonlySet<string> | null;
  /** Devices found by the search. */
  matches: ReadonlySet<string>;
  /** Devices that pass the filters, with their paths. Null: no filter is set. */
  visible: ReadonlySet<string> | null;
  toggle(id: string): void;
  /** Selects a device and opens its details. */
  open(id: string): void;
}

/** Below this level the indent stops, so that names stay readable on a phone. A number replaces it. */
const DEEP = 4;

function batteryIcon(level: number | null): string {
  if (level === null) return 'mdi:battery-unknown';
  const step = Math.min(10, Math.max(0, Math.round(level / 10)));
  if (step === 10) return 'mdi:battery';
  return step === 0 ? 'mdi:battery-outline' : `mdi:battery-${step * 10}`;
}

const KIND_ICONS: Record<DeviceKind, string> = {
  thermostat: 'mdi:thermostat',
  lock: 'mdi:lock',
  cover: 'mdi:window-shutter',
  fan: 'mdi:fan',
  light: 'mdi:lightbulb',
  smoke: 'mdi:smoke-detector',
  water: 'mdi:water-alert',
  motion: 'mdi:motion-sensor',
  window: 'mdi:window-closed-variant',
  door: 'mdi:door',
  plug: 'mdi:power-plug',
  thermometer: 'mdi:thermometer',
};

function deviceIcon(node: MeshNode, data: DeviceData | undefined): string {
  if (node.type === 'coordinator') return 'mdi:usb-flash-drive';
  if (data?.kind) return KIND_ICONS[data.kind];
  return node.type === 'router' ? 'mdi:router-wireless' : batteryIcon(data?.battery ?? null);
}

function row(
  ctx: ListContext,
  node: MeshNode,
  entry: TreeNode | null,
  children: boolean,
): TemplateResult {
  const level = entry && entry.hops > DEEP ? entry.hops : null;
  const { i18n } = ctx;
  const data = ctx.data.get(node.id);
  const coordinator = node.type === 'coordinator';
  const { lastSeen, lqi, battery, stale, unavailable } = describeDevice(node, entry, data, ctx);
  const warning = coordinator
    ? null
    : unavailable
      ? i18n.t('unavailable')
      : stale
        ? i18n.t('stale')
        : null;
  const strength = linkLevel(lqi, ctx.thresholds);
  const bars = linkBars(lqi, ctx.thresholds);
  const open = !ctx.collapsed.has(node.id);
  const match = ctx.matches.has(node.id);
  const place = ctx.path === null ? '' : ctx.path.has(node.id) ? 'path' : match ? '' : 'faded';

  const content = html`
    <span class="icon"><ha-icon .icon=${deviceIcon(node, data)} aria-hidden="true"></ha-icon>${
      level === null ? nothing : html`<span class="level" aria-hidden="true">${level}</span>`
    }</span>
    <span class="text">
      <span class="name">
        ${
          warning
            ? html`<ha-icon class="warning" icon="mdi:alert" aria-hidden="true"></ha-icon
                ><span class="sr">${warning}. </span>`
            : nothing
        }${match ? html`<span class="sr">${i18n.t('is_match')}. </span>` : nothing}<span class="label" title=${node.name}>${node.name}</span>
      </span>
      <span class="meta">
        <span class="sr">${i18n.t(node.type)}. ${
          level === null ? nothing : `${i18n.t('level', { level: String(level) })}. `
        }</span>
        ${coordinator ? html`<span aria-hidden="true">${i18n.t('coordinator')}</span>` : nothing}
        ${
          battery === null
            ? nothing
            : html`<span class="battery ${batteryLevel(battery)}">
                <ha-icon .icon=${batteryIcon(battery)} aria-hidden="true"></ha-icon>
                <span class="sr">${i18n.t('battery')} </span>${i18n.percent(battery)}
              </span>`
        }
        ${
          coordinator
            ? nothing
            : html`<span class="seen">
                <span class="sr">${i18n.t('last_seen')} </span>${
                  lastSeen === null ? '–' : i18n.relative(lastSeen, ctx.now)
                }
              </span>`
        }
        ${
          node.scanFailed
            ? html`<span class="failed">
                <ha-icon icon="mdi:help-circle-outline" aria-hidden="true"></ha-icon>
                ${i18n.t('no_answer')}
              </span>`
            : node.incomplete
              ? html`<span class="partial">
                  <ha-icon icon="mdi:help-circle-outline" aria-hidden="true"></ha-icon>
                  ${i18n.t('incomplete')}
                </span>`
              : nothing
        }
      </span>
    </span>
    ${
      coordinator
        ? nothing
        : html`<span class="link ${strength}">
            <span class="sr">${i18n.t('link_quality')} </span>
            <span class="lqi">${lqi === null ? '–' : i18n.number(lqi)}</span>
            <span class="bars" aria-hidden="true">
              ${[1, 2, 3, 4].map((bar) => html`<i class=${bar <= bars ? 'on' : ''}></i>`)}
            </span>
            <span class="sr">, ${i18n.t(`level_${strength}`)}</span>
          </span>`
    }
  `;

  return html`<div class="row ${warning ? 'dim' : ''} ${children ? 'parent' : ''} ${place} ${match ? 'match' : ''} ${ctx.selected === node.id ? 'selected' : ''}">
    ${
      children
        ? html`<button
            type="button"
            class="chevron"
            data-focus="t:${node.id}"
            aria-expanded=${open ? 'true' : 'false'}
            aria-label=${i18n.t(open ? 'collapse' : 'expand', { name: node.name })}
            @click=${() => ctx.toggle(node.id)}
          >
            <ha-icon
              .icon=${open ? 'mdi:chevron-down' : 'mdi:chevron-right'}
              aria-hidden="true"
            ></ha-icon>
          </button>`
        : html`<span class="chevron"></span>`
    }
    <button
      type="button"
      class="main"
      data-focus="m:${node.id}"
      aria-haspopup="dialog"
      aria-current=${ctx.selected === node.id ? 'true' : nothing}
      @click=${() => ctx.open(node.id)}
    >
      ${content}
    </button>
  </div>`;
}

const isVisible = (ctx: ListContext, node: MeshNode): boolean => ctx.visible?.has(node.id) ?? true;

function branch(ctx: ListContext, entry: TreeNode): TemplateResult {
  const { node } = entry;
  const children = entry.children.filter((child) => isVisible(ctx, child.node));
  const { lqi } = describeDevice(node, entry, ctx.data.get(node.id), ctx);
  const level = linkLevel(lqi, ctx.thresholds);
  return html`<li class=${level}>
    ${row(ctx, node, entry, children.length > 0)}
    ${
      children.length > 0 && !ctx.collapsed.has(node.id)
        ? html`<ul role="list" class=${entry.hops >= DEEP ? 'deep' : ''}>
            ${repeat(
              children,
              (child) => child.node.id,
              (child) => branch(ctx, child),
            )}
          </ul>`
        : nothing
    }
  </li>`;
}

const incompleteRouters = (entry: TreeNode): string[] => [
  ...(entry.node.incomplete ? [entry.node.name] : []),
  ...entry.children.flatMap(incompleteRouters),
];

/** Safari does not treat a list without markers as a list, unless its role is explicit. */
export function renderList(ctx: ListContext, tree: MeshTree): TemplateResult {
  const partial = [
    ...(tree.root ? incompleteRouters(tree.root) : []),
    ...tree.unrouted.filter((node) => node.incomplete).map((node) => node.name),
  ];
  const unrouted = tree.unrouted.filter((node) => isVisible(ctx, node));
  return html`
    ${tree.root && isVisible(ctx, tree.root.node) ? html`<ul role="list" class="tree">${branch(ctx, tree.root)}</ul>` : nothing}
    ${
      unrouted.length > 0
        ? html`<section>
            <h3>${ctx.i18n.t('unrouted')}</h3>
            <p>${ctx.i18n.t('unrouted_text')}</p>
            ${
              partial.length > 0
                ? html`<p>
                    ${ctx.i18n.plural('partial', partial.length, { names: ctx.i18n.list(partial) })}
                  </p>`
                : nothing
            }
            <ul role="list" class="flat">
              ${repeat(
                unrouted,
                (node) => node.id,
                (node) => html`<li>${row(ctx, node, null, false)}</li>`,
              )}
            </ul>
          </section>`
        : nothing
    }
  `;
}

export const listStyles = css`
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  ul ul {
    --indent: 20px;
    padding-left: var(--indent);
  }
  ul ul.deep {
    --indent: 0px;
  }
  li {
    position: relative;
  }
  /* The elbow leads from below the parent's chevron to this row. */
  ul ul > li::before {
    content: '';
    position: absolute;
    box-sizing: border-box;
    left: calc(14px - var(--indent));
    top: 0;
    height: 24px;
    width: calc(var(--indent) - 9px);
    border: solid var(--line);
    border-width: 0 0 2px 2px;
    border-bottom-left-radius: 10px;
    pointer-events: none;
  }
  ul ul > li:has(> .row:not(.parent))::before {
    width: calc(var(--indent) + 20px);
  }
  ul ul > li:not(:last-child)::after {
    content: '';
    position: absolute;
    left: calc(14px - var(--indent));
    top: 14px;
    bottom: 0;
    border-left: 2px solid var(--divider-color, #c7c7c7);
    pointer-events: none;
  }
  ul ul.deep > li::before,
  ul ul.deep > li::after {
    display: none;
  }
  li {
    --line: var(--divider-color, #c7c7c7);
  }
  li.good {
    --line: var(--success-color, #43a047);
  }
  li.weak {
    --line: var(--ztc-warning);
  }
  li.poor {
    --line: var(--error-color, #db4437);
  }
  /* Aligned to the top, so that the lines meet the icon if a name takes two lines. */
  .row {
    display: flex;
    align-items: flex-start;
    min-height: 48px;
  }
  button {
    font: inherit;
    color: inherit;
    background: none;
    border: 0;
    padding: 0;
    cursor: pointer;
    border-radius: 8px;
  }
  .row.match .label {
    text-decoration: underline 2px var(--ztc-accent);
    text-underline-offset: 3px;
  }
  .row.selected .label {
    font-weight: 700;
  }
  button:focus-visible {
    outline: 2px solid var(--ztc-accent);
    outline-offset: -2px;
  }
  .chevron,
  .main {
    /* Keeps a row that is scrolled to clear of the header of the dashboard and of the bar at the
       bottom of the card. */
    scroll-margin: 72px 0;
  }
  .chevron {
    flex: 0 0 44px;
    height: 48px;
    /* The target stays 44 px wide but reaches into the empty indent. */
    margin-left: -8px;
    display: flex;
    align-items: center;
    justify-content: center;
    --mdc-icon-size: 18px;
  }
  .main {
    /* The background never changes, not even while a finger is on it. */
    -webkit-tap-highlight-color: transparent;
    flex: 1;
    min-width: 0;
    min-height: 48px;
    display: flex;
    align-items: flex-start;
    gap: 6px;
    text-align: left;
  }
  .icon {
    position: relative;
    flex: 0 0 32px;
    height: 32px;
    margin-top: 8px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    background: color-mix(in srgb, var(--primary-color, #03a9f4) 16%, transparent);
    --mdc-icon-size: 18px;
  }
  .level {
    position: absolute;
    right: -4px;
    bottom: -4px;
    min-width: 16px;
    box-sizing: border-box;
    padding: 0 3px;
    border-radius: 8px;
    font-size: 11px;
    line-height: 1.45;
    text-align: center;
    color: var(--primary-text-color, #212121);
    background-color: Canvas;
    background-image: var(--ztc-surface);
    border: 1px solid var(--divider-color, #c7c7c7);
  }
  .text {
    padding: 6px 0;
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .name {
    display: flex;
    align-items: center;
    gap: 4px;
    line-height: 1.43;
  }
  .label {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    overflow: hidden;
    overflow-wrap: anywhere;
    hyphens: auto;
  }
  .meta {
    display: flex;
    flex-wrap: wrap;
    column-gap: 8px;
    font-size: 12px;
    line-height: 1.34;
    color: var(--secondary-text-color, #5f6368);
    --mdc-icon-size: 14px;
  }
  .meta > span:not(.sr) {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    white-space: nowrap;
  }
  .battery {
    --mdc-icon-size: 16px;
  }
  .battery.good ha-icon {
    color: var(--success-color, #43a047);
  }
  .battery.weak ha-icon {
    color: var(--ztc-warning);
  }
  .battery.poor ha-icon {
    color: var(--error-color, #db4437);
  }
  .warning {
    flex: none;
    color: var(--ztc-warning);
    --mdc-icon-size: 16px;
  }
  /* Text and icon stay readable. The bars keep their colour, which would be too weak otherwise. */
  .faded .label,
  .dim .label {
    color: var(--secondary-text-color, #5f6368);
  }
  /* Not the whole circle, because the number of the level has to stay readable. */
  .faded .icon,
  .dim .icon {
    background: color-mix(in srgb, var(--primary-color, #03a9f4) 10%, transparent);
  }
  .faded .icon ha-icon,
  .dim .icon ha-icon {
    opacity: 0.6;
  }
  .link {
    flex: 0 0 auto;
    margin-top: 10px;
    min-width: 30px;
    margin-right: 4px;
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    font-size: 12px;
    line-height: 1.34;
  }
  .bars {
    display: flex;
    align-items: flex-end;
    gap: 2px;
    height: 12px;
  }
  .bars i {
    width: 4px;
    border-radius: 1px;
    background: var(--divider-color, #c7c7c7);
  }
  .bars i:nth-child(1) {
    height: 3px;
  }
  .bars i:nth-child(2) {
    height: 6px;
  }
  .bars i:nth-child(3) {
    height: 9px;
  }
  .bars i:nth-child(4) {
    height: 12px;
  }
  .link.good .bars i.on {
    background: var(--success-color, #43a047);
  }
  .link.weak .bars i.on {
    background: var(--ztc-warning);
  }
  .link.poor .bars i.on {
    background: var(--error-color, #db4437);
  }
  @media (forced-colors: active) {
    .link .bars i {
      forced-color-adjust: none;
      background: Canvas;
    }
    .link .bars i.on:nth-child(n) {
      background: CanvasText;
    }
  }
  h3 {
    margin: 16px 8px 4px;
    font-size: 14px;
  }
  section p {
    margin: 0 8px 4px;
    font-size: 12px;
    color: var(--secondary-text-color, #5f6368);
  }
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
`;
