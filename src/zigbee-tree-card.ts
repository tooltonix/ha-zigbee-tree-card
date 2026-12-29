import { css, html, LitElement, nothing, type PropertyValues } from 'lit';
import { type CardConfig, DEFAULT_SCAN_BUTTON, DEFAULT_SENSOR, parseConfig } from './config';
import { configForm } from './editor';
import { type DeviceData, readDeviceData, zigbeeEntries } from './ha/device-data';
import type { HomeAssistant, RegistryEntry, Unsubscribe } from './ha/types';
import { type Localizer, localizer } from './i18n';
import { listStyles, renderList } from './layouts/list';
import { buildTree } from './model/build-tree';
import { diagnose } from './model/diagnosis';
import { findProblems, listDevices, type ProblemKind, pathTo } from './model/insights';
import type { MeshTree, NetworkMap } from './model/types';
import { Scan } from './scan';
import { LiveSource, loadCachedMap, requestScan } from './sources/z2m-live';
import { parseMapSensor } from './sources/zigbee2mqtt';
import { renderSummary, summaryStyles } from './summary';

type Mode = 'sensor' | 'live' | 'none';

const OLD_MAP = 7 * 24 * 3_600_000;

export class ZigbeeTreeCard extends LitElement {
  static override properties = { hass: { attribute: false }, revision: { state: true } };

  declare hass: HomeAssistant | undefined;
  declare revision: number;

  private config: CardConfig = parseConfig({});
  private i18n: Localizer = localizer('en');
  private map: NetworkMap | null = null;
  private tree: MeshTree | null = null;
  private treeKey: { map: NetworkMap; locale: string } | null = null;
  private data = new Map<string, DeviceData>();
  private readonly collapsed = new Set<string>();
  private openProblem: ProblemKind | null = null;
  private found: string | null = null;
  private readonly scan = new Scan(() => this.changed());

  private registry: RegistryEntry[] = [];
  private registryRequested = false;
  private registryEvents: Promise<Unsubscribe | undefined> | undefined;
  private reload: ReturnType<typeof setTimeout> | undefined;
  private watched = new Set<string>();

  private live: LiveSource | null = null;
  private liveMap: NetworkMap | null = null;
  private liveError = false;
  private sensorState: unknown;
  private sensorMap: NetworkMap | null = null;

  private clock: ReturnType<typeof setInterval> | undefined;
  private focused: string | null = null;

  constructor() {
    super();
    this.revision = 0;
  }

  setConfig(config: unknown): void {
    const next = parseConfig(config);
    if (next.base_topic !== this.config.base_topic) this.stopLive();
    this.config = next;
    this.sensorState = undefined;
    this.changed();
  }

  getCardSize(): number {
    return Math.max(3, 2 + (this.map?.nodes.length ?? 0));
  }

  getGridOptions() {
    return { columns: 12, min_columns: 6, rows: 'auto' };
  }

  static getStubConfig(): Record<string, unknown> {
    return {};
  }

  static getConfigForm() {
    return configForm(document.documentElement.lang || 'en');
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.clock = setInterval(() => this.changed(), 60_000);
    this.changed();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    clearInterval(this.clock);
    clearTimeout(this.reload);
    this.stopLive();
    this.scan.reset();
    void this.registryEvents?.then((unsubscribe) => unsubscribe?.());
    this.registryEvents = undefined;
    this.registryRequested = false;
  }

  private changed(): void {
    this.revision++;
  }

  private stopLive(): void {
    this.live?.stop();
    this.live = null;
    this.liveMap = null;
    this.liveError = false;
  }

  /** Home Assistant keeps a removed entity as an unavailable leftover, marked `restored`. */
  private provides(entityId: string): boolean {
    const entity = this.hass?.states[entityId];
    return Boolean(entity) && entity?.attributes.restored !== true;
  }

  private get sensorId(): string | undefined {
    return this.config.entity ?? (this.provides(DEFAULT_SENSOR) ? DEFAULT_SENSOR : undefined);
  }

  private get buttonId(): string {
    return this.config.scan_button ?? DEFAULT_SCAN_BUTTON;
  }

  private get mode(): Mode {
    if (this.sensorId) return 'sensor';
    return this.hass?.user?.is_admin ? 'live' : 'none';
  }

  protected override shouldUpdate(changed: PropertyValues): boolean {
    if (changed.has('revision')) return true;
    const before = changed.get('hass') as HomeAssistant | undefined;
    const after = this.hass;
    if (!before || !after) return true;
    return (
      before.devices !== after.devices ||
      before.connection !== after.connection ||
      before.connected !== after.connected ||
      before.language !== after.language ||
      before.locale?.language !== after.locale?.language ||
      before.locale?.time_format !== after.locale?.time_format ||
      before.user?.is_admin !== after.user?.is_admin ||
      [DEFAULT_SENSOR, this.config.entity, this.buttonId, ...this.watched].some(
        (id) => id !== undefined && before.states[id] !== after.states[id],
      )
    );
  }

  private loadRegistry(): void {
    const hass = this.hass;
    if (!hass) return;
    this.registryRequested = true;
    hass.callWS<RegistryEntry[]>({ type: 'config/entity_registry/list' }).then(
      (registry) => {
        this.registry = registry;
        this.changed();
      },
      () => {
        // The card works without live values.
      },
    );
    this.registryEvents ??= hass.connection
      .subscribeEvents(() => {
        clearTimeout(this.reload);
        this.reload = setTimeout(() => this.loadRegistry(), 500);
      }, 'entity_registry_updated')
      .catch(() => undefined);
  }

  private startLive(): void {
    if (this.live || !this.hass) return;
    const source = new LiveSource(this.hass.connection, this.config.base_topic, (map) => {
      this.liveMap = map;
      this.changed();
    });
    this.live = source;
    this.liveMap = loadCachedMap(this.config.base_topic);
    source.start().catch(() => {
      this.liveError = true;
      this.changed();
    });
  }

  private readSensor(): NetworkMap | null {
    const entity = this.sensorId ? this.hass?.states[this.sensorId] : undefined;
    if (entity !== this.sensorState) {
      this.sensorState = entity;
      this.sensorMap = entity ? parseMapSensor(entity.state, entity.attributes) : null;
    }
    return this.sensorMap;
  }

  protected override willUpdate(): void {
    const hass = this.hass;
    if (!hass || !this.isConnected) return;
    this.focused = this.shadowRoot?.activeElement?.getAttribute('data-focus') ?? null;
    if (!this.registryRequested) this.loadRegistry();

    this.i18n = localizer(
      this.config.language ?? hass.locale?.language ?? hass.language ?? 'en',
      hass.locale?.time_format,
    );

    const mode = this.mode;
    if (mode === 'live') this.startLive();
    else this.stopLive();
    this.map = mode === 'sensor' ? this.readSensor() : this.liveMap;

    // The tree only depends on the map and the sort locale.
    const { locale } = this.i18n;
    if (!this.map) this.tree = null;
    else if (this.treeKey?.map !== this.map || this.treeKey.locale !== locale) {
      this.tree = buildTree(this.map, locale);
    }
    this.treeKey = this.map ? { map: this.map, locale } : null;

    const entries = zigbeeEntries(hass.devices, this.registry);
    this.watched = new Set([...entries.values()].flat().map((entry) => entry.entity_id));
    this.data = readDeviceData(hass.states, entries);

    if (hass.connected === false) this.scan.disconnected();
    this.scan.observe(this.map?.scannedAt ?? null);
  }

  protected override updated(): void {
    if (!this.focused || this.shadowRoot?.activeElement) return;
    // Reordering a list can drop the focus.
    const target = [...(this.shadowRoot?.querySelectorAll<HTMLElement>('[data-focus]') ?? [])].find(
      (element) => element.dataset.focus === this.focused,
    );
    target?.focus({ preventScroll: true });
  }

  private canScan(): boolean {
    const hass = this.hass;
    if (!hass || !this.config.show_scan) return false;
    const mode = this.mode;
    if (mode === 'none') return false;
    return Boolean(hass.user?.is_admin) || this.provides(this.buttonId);
  }

  private startScan(): void {
    const hass = this.hass;
    if (!hass) return;
    const call = hass.callService.bind(hass);
    void this.scan.start(this.map?.scannedAt ?? null, async () => {
      if (this.mode === 'sensor' && this.provides(this.buttonId)) {
        return call('input_button', 'press', { entity_id: this.buttonId });
      }
      // In live mode the subscription must exist before the answer arrives.
      await this.live?.start();
      return requestScan(call, this.config.base_topic);
    });
  }

  private toggle(id: string): void {
    if (!this.collapsed.delete(id)) this.collapsed.add(id);
    this.changed();
  }

  private diagnosis(tree: MeshTree, now: number) {
    const { stale_after: staleAfter, battery_low: batteryLow, thresholds } = this.config;
    const limits = { now, staleAfter, batteryLow, thresholds };
    const devices = listDevices(tree, this.data, limits);
    return diagnose(tree, devices, findProblems(devices, limits), batteryLow);
  }

  private toggleProblem(kind: ProblemKind): void {
    this.openProblem = this.openProblem === kind ? null : kind;
    this.found = null;
    this.changed();
  }

  private async showDevice(id: string): Promise<void> {
    if (!this.tree) return;
    for (const parent of pathTo(this.tree, id)) this.collapsed.delete(parent);
    this.found = id;
    this.changed();
    await this.updateComplete;
    const row = this.shadowRoot?.querySelector<HTMLElement>(`[data-focus="m:${CSS.escape(id)}"]`);
    row?.focus({ preventScroll: true });
    row?.scrollIntoView({ block: 'center' });
  }

  private openEntity(entityId: string): void {
    this.dispatchEvent(
      new CustomEvent('hass-more-info', { detail: { entityId }, bubbles: true, composed: true }),
    );
  }

  private message(kind: 'info' | 'warn', text: string) {
    return html`<p class="message ${kind}">
      <ha-icon
        .icon=${kind === 'warn' ? 'mdi:alert' : 'mdi:information-outline'}
        aria-hidden="true"
      ></ha-icon>
      <span>${text}</span>
    </p>`;
  }

  private empty() {
    const { t } = this.i18n;
    const mode = this.mode;
    if (mode === 'none') return html`<div class="empty"><p>${t('need_package')}</p></div>`;
    const entity = this.config.entity;
    if (entity && !this.hass?.states[entity]) {
      return html`<div class="empty"><p>${t('no_entity', { entity })}</p></div>`;
    }
    return html`<div class="empty">
      <p><strong>${t('no_map')}</strong></p>
      <p>${t(this.canScan() ? 'no_map_scan' : 'no_map_wait')}</p>
    </div>`;
  }

  protected override render() {
    if (!this.hass) return nothing;
    const { i18n, map, tree } = this;
    const { t } = i18n;
    const now = Date.now();
    const status = this.scan.status;
    const scanning = status === 'scanning';
    const scannedAt = map?.scannedAt ?? null;
    const empty = !map || map.nodes.length === 0;

    return html`<ha-card>
      <header>
        <div class="heading">
          <h2>${this.config.title ?? t('title')}</h2>
          ${
            scannedAt === null
              ? nothing
              : html`<div class="time">${t('scanned', { time: i18n.dateTime(scannedAt) })}</div>`
          }
        </div>
        ${
          this.canScan()
            ? html`<button
                type="button"
                class="scan"
                data-focus="scan"
                aria-disabled=${scanning ? 'true' : 'false'}
                @click=${() => this.startScan()}
              >
                <ha-icon
                  class=${scanning ? 'spin' : ''}
                  icon="mdi:refresh"
                  aria-hidden="true"
                ></ha-icon>
                ${t(scanning ? 'scanning' : 'scan')}
              </button>`
            : nothing
        }
      </header>
      <div role="status">
        ${
          status === 'timeout' || status === 'error' || status === 'disconnected'
            ? this.message('warn', t(`scan_${status}`))
            : nothing
        }
        ${this.liveError ? this.message('warn', t('live_error')) : nothing}
      </div>
      ${
        scannedAt !== null && now - scannedAt > OLD_MAP
          ? this.message('warn', t('old_map'))
          : nothing
      }
      ${
        empty || !tree
          ? this.empty()
          : html`${renderSummary(
              {
                i18n,
                open: this.openProblem,
                toggle: (kind) => this.toggleProblem(kind),
                show: (id) => void this.showDevice(id),
              },
              this.diagnosis(tree, now),
            )}
            ${renderList(
              {
                i18n,
                now,
                staleAfter: this.config.stale_after,
                thresholds: this.config.thresholds,
                data: this.data,
                collapsed: this.collapsed,
                found: this.found,
                toggle: (id) => this.toggle(id),
                open: (entityId) => this.openEntity(entityId),
              },
              tree,
            )}
            ${
              map.nodes.some((node) => node.type === 'router')
                ? this.message('info', t('estimated'))
                : nothing
            }`
      }
    </ha-card>`;
  }

  static override styles = [
    listStyles,
    summaryStyles,
    css`
      :host {
        display: block;
      }
      ha-card {
        display: block;
        padding: 8px;
        overflow: hidden;
        color: var(--primary-text-color, #212121);
      }
      header {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 0 0 8px 8px;
      }
      .heading {
        flex: 1;
        min-width: 0;
      }
      h2 {
        margin: 0;
        font-size: 20px;
        font-weight: 500;
        line-height: 28px;
      }
      .time {
        font-size: 12px;
        color: var(--secondary-text-color, #5f6368);
      }
      .scan {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        min-height: 44px;
        padding: 0 16px;
        border-radius: 22px;
        background: color-mix(in srgb, var(--primary-color, #03a9f4) 16%, transparent);
        --mdc-icon-size: 18px;
      }
      .scan[aria-disabled='true'] {
        cursor: default;
        opacity: 0.8;
      }
      .spin {
        animation: spin 1s linear infinite;
      }
      @keyframes spin {
        to {
          transform: rotate(360deg);
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .spin {
          animation: none;
        }
      }
      .message {
        display: flex;
        gap: 8px;
        margin: 8px;
        font-size: 13px;
        line-height: 18px;
        --mdc-icon-size: 18px;
      }
      .message ha-icon {
        flex: none;
      }
      .warn ha-icon {
        color: var(--warning-color, #ffa600);
      }
      .empty {
        padding: 8px;
      }
    `,
  ];
}

if (!customElements.get('zigbee-tree-card')) {
  customElements.define('zigbee-tree-card', ZigbeeTreeCard);
  const registry = window as unknown as { customCards?: unknown[] };
  registry.customCards ??= [];
  registry.customCards.push({
    type: 'zigbee-tree-card',
    name: 'Zigbee Tree Card',
    description: 'Your Zigbee mesh as a readable tree.',
  });
}
