import { css, html, nothing, type TemplateResult } from 'lit';
import type { LastBattery } from './ha/battery-history';
import type { DeviceInfo, Reading } from './ha/device-data';
import type { Localizer } from './i18n';
import { DEEP } from './layouts/list';
import type { Device } from './model/insights';
import { linkLevel, type Thresholds } from './model/link-quality';

export interface Stop {
  name: string;
  icon: string;
}

export interface DetailsContext {
  i18n: Localizer;
  now: number;
  thresholds: Thresholds;
  device: Device;
  info: DeviceInfo | undefined;
  temperature: Reading | null;
  humidity: Reading | null;
  /** From the coordinator down to the device. Empty without a route. */
  way: Stop[];
  /** Likely causes of its problems, as finished sentences. */
  causes: string[];
  lastBattery: LastBattery | null;
  /** Null if the device has no branch. */
  collapsed: boolean | null;
  close(): void;
  toggle(): void;
  /** Null without an entity. */
  moreInfo: (() => void) | null;
  /** Null without access to the device page. */
  devicePage: (() => void) | null;
}

function battery({ i18n, now, device, lastBattery }: DetailsContext): string | null {
  if (device.battery !== null) return i18n.percent(device.battery);
  if (!lastBattery) return device.hasBattery ? '–' : null;
  return i18n.t('last_battery', {
    percent: i18n.percent(lastBattery.percent),
    time: i18n.relative(lastBattery.at, now),
  });
}

/** One step further in with every stop, as in the list. */
const renderWay = (way: Stop[]): TemplateResult =>
  html`<ol class="way">
    ${way.map(
      ({ name, icon }, step) => html`<li
        class=${step > DEEP ? 'straight' : nothing}
        style="--step: ${Math.min(step, DEEP)}"
      >
        <ha-icon .icon=${icon} aria-hidden="true"></ha-icon><span>${name}</span>
      </li>`,
    )}
  </ol>`;

export function renderDetails(ctx: DetailsContext): TemplateResult {
  const { i18n, device, info, way, now } = ctx;
  const { node, entry, lqi, lastSeen } = device;
  const coordinator = node.type === 'coordinator';
  const level = i18n.t(`level_${linkLevel(lqi, ctx.thresholds)}`);
  const link = lqi === null ? '–' : `${i18n.number(lqi)} (${level})`;
  const seen =
    lastSeen === null ? '–' : `${i18n.relative(lastSeen, now)} (${i18n.dateTime(lastSeen)})`;
  const reading = (value: Reading | null): string | null =>
    value && `${i18n.number(value.value)} ${value.unit}`.trim();
  const status = [
    device.unavailable ? i18n.t('unavailable') : device.stale ? i18n.t('stale') : '',
    node.scanFailed ? i18n.t('no_answer') : node.incomplete ? i18n.t('incomplete') : '',
  ].filter(Boolean);
  const facts: [string, string | TemplateResult | null][] = [
    [i18n.t('status'), coordinator || status.length === 0 ? null : i18n.list(status)],
    [i18n.t('temperature'), reading(ctx.temperature)],
    [i18n.t('humidity'), reading(ctx.humidity)],
    [i18n.t('area'), info?.area ?? null],
    [i18n.t('model'), info?.model ?? null],
    [i18n.t('way'), coordinator ? null : way.length > 0 ? renderWay(way) : i18n.t('unrouted')],
    [i18n.t('hops'), coordinator || !entry ? null : i18n.number(entry.hops)],
    [i18n.t('link_quality'), coordinator ? null : link],
    [i18n.t('battery'), battery(ctx)],
    [i18n.t('last_seen'), coordinator ? null : seen],
  ];
  const action = (icon: string, text: string, run: (() => void) | null) =>
    run
      ? html`<button type="button" class="action" @click=${run}>
          <ha-icon .icon=${icon} aria-hidden="true"></ha-icon>${text}
        </button>`
      : nothing;

  return html`<div class="sheet">
    <div class="head">
      <div class="heading">
        <h2 id="details-title">${node.name}</h2>
        <div class="time">${i18n.t(node.type)}</div>
      </div>
      <button type="button" class="close" aria-label=${i18n.t('close')} @click=${ctx.close}>
        <ha-icon icon="mdi:close" aria-hidden="true"></ha-icon>
      </button>
    </div>
    ${ctx.causes.map(
      (cause) => html`<p class="message warn">
        <ha-icon icon="mdi:alert" aria-hidden="true"></ha-icon><span>${cause}</span>
      </p>`,
    )}
    <dl>
      ${facts.map(([name, value]) =>
        value === null
          ? nothing
          : html`<div class=${typeof value === 'string' ? nothing : 'wide'}><dt>${name}</dt><dd>${value}</dd></div>`,
      )}
    </dl>
    <div class="actions">
      ${action('mdi:information-outline', i18n.t('more_info'), ctx.moreInfo)}
      ${action('mdi:cog', i18n.t('device_page'), ctx.devicePage)}
      ${action(
        ctx.collapsed ? 'mdi:chevron-right' : 'mdi:chevron-down',
        i18n.t(ctx.collapsed ? 'expand_branch' : 'collapse_branch'),
        ctx.collapsed === null ? null : ctx.toggle,
      )}
    </div>
  </div>`;
}

export const detailsStyles = css`
  .details {
    box-sizing: border-box;
    width: min(420px, calc(100vw - 32px));
    max-height: 85vh;
    padding: 0;
    border: 0;
    border-radius: 16px;
    overflow: auto;
    overscroll-behavior: contain;
    color: var(--primary-text-color, #212121);
    background-color: Canvas;
    background-image: var(--ztc-dialog);
  }
  .details::backdrop {
    background: rgb(0 0 0 / 45%);
  }
  .sheet {
    padding: 16px;
  }
  .head {
    display: flex;
    align-items: flex-start;
    gap: 8px;
  }
  .head h2 {
    overflow-wrap: anywhere;
  }
  .close {
    flex: 0 0 44px;
    height: 44px;
    margin: -8px -8px 0 0;
  }
  dl {
    margin: 8px 0;
    font-size: 14px;
  }
  dl div {
    display: flex;
    gap: 12px;
    padding: 8px;
    border-bottom: 1px solid var(--divider-color, #c7c7c7);
    line-height: 1.43;
  }
  dt {
    flex: 0 0 45%;
    color: var(--secondary-text-color, #5f6368);
  }
  dd {
    flex: 1;
    min-width: 0;
    margin: 0;
    overflow-wrap: anywhere;
  }
  /* Below its name, so that long names have room. */
  dl .wide {
    display: block;
  }
  .wide dd {
    margin-top: 4px;
  }
  .way {
    margin: 0;
    padding: 0;
    list-style: none;
    --mdc-icon-size: 20px;
  }
  .way li {
    position: relative;
    display: flex;
    gap: 12px;
    --left: calc(var(--step) * 24px);
    padding: 4px 0 4px var(--left);
  }
  .way li:last-child {
    font-weight: 500;
  }
  .way ha-icon {
    flex: none;
    color: var(--secondary-text-color, #5f6368);
  }
  .way span {
    min-width: 0;
  }
  /* The line from one stop to the next, as in the tree: down from the icon, then around the corner. */
  .way li:not(:last-child)::after,
  .way li:not(:first-child)::before {
    content: '';
    position: absolute;
    box-sizing: border-box;
    border: solid var(--divider-color, #c7c7c7);
  }
  .way li:not(:last-child)::after {
    top: 26px;
    bottom: 0;
    left: calc(var(--left) + 9px);
    border-width: 0 0 0 2px;
  }
  .way li:not(:first-child)::before {
    top: 0;
    left: calc(var(--left) - 15px);
    width: 13px;
    height: 15px;
    border-width: 0 0 2px 2px;
    border-bottom-left-radius: 8px;
  }
  .way li.straight::before {
    left: calc(var(--left) + 9px);
    width: 2px;
    height: 2px;
    border-width: 0 0 0 2px;
    border-radius: 0;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .action {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 44px;
    padding: 0 16px;
    border-radius: 22px;
    background: color-mix(in srgb, var(--primary-color, #03a9f4) 16%, transparent);
    --mdc-icon-size: 18px;
  }
  /* A bottom sheet on phones. */
  @media (max-width: 600px) {
    .details {
      width: 100vw;
      max-width: 100vw;
      margin: auto 0 0;
      border-radius: 16px 16px 0 0;
    }
    .sheet {
      padding-bottom: calc(16px + env(safe-area-inset-bottom));
    }
  }
  @media (forced-colors: active) {
    .details,
    .action {
      border: 1px solid CanvasText;
    }
  }
`;
