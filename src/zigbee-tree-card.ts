import { css, html, LitElement, nothing, type PropertyValues } from 'lit';
import {
  type CardConfig,
  DEFAULT_SCAN_BUTTON,
  DEFAULT_SENSOR,
  pageLanguage,
  parseConfig,
} from './config';
import { detailsStyles, renderDetails } from './details';
import { configForm } from './editor';
import { filterStyles, renderFilters } from './filter-panel';
import { type LastBattery, loadLastBattery } from './ha/battery-history';
import {
  type DeviceData,
  type DeviceKind,
  readDeviceData,
  readDeviceInfo,
  zigbeeEntries,
} from './ha/device-data';
import type { HomeAssistant, RegistryEntry, Unsubscribe } from './ha/types';
import { type Localizer, localizer } from './i18n';
import { deviceIcon, listStyles, renderList } from './layouts/list';
import { buildTree } from './model/build-tree';
import { type Diagnosis, diagnose } from './model/diagnosis';
import {
  type Device,
  describeDevice,
  findEntry,
  findProblems,
  listDevices,
  type ProblemKind,
  pathTo,
} from './model/insights';
import {
  applyFilters,
  type Choice,
  choices,
  countFilters,
  type Filter,
  search,
  withFilter,
  withPaths,
} from './model/search';
import type { MeshTree, NetworkMap } from './model/types';
import { type PanelContext, type PanelName, panelStyles } from './panel';
import { explain, problemStyles, renderProblems } from './problem-panel';
import { Scan, type ScanStatus } from './scan';
import { releasePage, showModal } from './scroll-lock';
import { LiveSource, loadCachedMap, requestScan } from './sources/z2m-live';
import { parseMapSensor } from './sources/zigbee2mqtt';

type Mode = 'sensor' | 'live' | 'none';

const OLD_MAP = 7 * 24 * 3_600_000;
/** Its height in px. It stays on top of the scrolling page. */
const DASHBOARD_HEADER = 56;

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
  private selected: string | null = null;
  private query = '';
  private filters = new Set<Filter>();
  /** Chosen area and kind of device. Null: all, empty: devices without one. */
  private area: string | null = null;
  private kind: string | null = null;
  private areas: Choice[] = [];
  private counts: Record<Filter, number> = { router: 0, end_device: 0, weak: 0, far: 0 };
  private kinds: Choice[] = [];
  /** Expand the branches of all visible devices with the next update. */
  private reveal = false;
  private jump: ReturnType<typeof setTimeout> | undefined;
  /** What a screen reader hears. Only actions and scans set it, never live values. */
  private announcement = '';
  /** The state of the scan that was announced last. */
  private heard: ScanStatus = 'idle';
  private silence: ReturnType<typeof setTimeout> | undefined;
  private typing: ReturnType<typeof setTimeout> | undefined;
  /** Derived from the map, the live values, the filters and the search. */
  private devices: Device[] = [];
  private problems: Diagnosis[] = [];
  private filtered: string[] | null = null;
  private visible: Set<string> | null = null;
  private found: string[] = [];
  private detailsOpen = false;
  private lastBattery: LastBattery | null = null;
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
  /** Where the focus goes if its control disappears with the next update, best first. */
  private refuge: string[] = [];
  /** A click only counts as next to the panel if it also began there. */
  private pressedBeside = false;

  constructor() {
    super();
    this.revision = 0;
  }

  setConfig(config: unknown): void {
    const next = parseConfig(config);
    if (next.base_topic !== this.config.base_topic) this.stopLive();
    this.config = next;
    this.sensorState = undefined;
    // Otherwise a card with a wrong sensor would keep the map of the one before.
    this.sensorMap = null;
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
    return configForm(pageLanguage());
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.clock = setInterval(() => this.changed(), 60_000);
    this.changed();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    clearInterval(this.clock);
    // A dialog that leaves the page open comes back without its backdrop, in the middle of the card.
    this.detailsOpen = false;
    this.detailsDialog?.close();
    this.openedPanel?.close();
    releasePage();
    clearTimeout(this.reload);
    clearTimeout(this.jump);
    clearTimeout(this.typing);
    clearTimeout(this.silence);
    this.announcement = '';
    this.stopLive();
    this.scan.reset();
    this.heard = 'idle';
    void this.registryEvents?.then((unsubscribe) => unsubscribe?.());
    this.registryEvents = undefined;
    this.registryRequested = false;
  }

  private get detailsDialog(): HTMLDialogElement | null | undefined {
    return this.shadowRoot?.querySelector<HTMLDialogElement>('dialog.details');
  }

  /**
   * The panel on the screen. Which one is open is only known to the dialogs themselves, so no
   * update can open one again.
   */
  private get openedPanel(): HTMLDialogElement | null | undefined {
    return this.shadowRoot?.querySelector<HTMLDialogElement>('dialog.panel[open]');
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
      before.areas !== after.areas ||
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
      .catch(() => {
        // The next attempt subscribes again.
        this.registryEvents = undefined;
        return undefined;
      });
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
      if (this.live !== source) return;
      this.liveError = true;
      this.say(this.i18n.t('live_error'));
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
    this.rememberFocus();
    // Changes during an interruption are not reported, and a request can fail because of it.
    if (hass.connected === false) this.registryRequested = false;
    else if (!this.registryRequested) this.loadRegistry();

    this.i18n = localizer(
      this.config.language ?? hass.locale?.language ?? hass.language ?? 'en',
      hass.locale?.time_format,
    );

    const mode = this.mode;
    if (mode === 'live') this.startLive();
    else this.stopLive();
    this.map = mode === 'sensor' ? this.readSensor() : this.liveMap;

    const known = this.map?.nodes.some(({ id }) => id === this.selected);
    if (!known) {
      // Closing returns the focus to the row, which is gone too.
      if (this.detailsOpen) this.rememberFocus(`m:${this.selected}`);
      this.detailsOpen = false;
    }
    // Without a map the selection waits: the sensor may only be unavailable for a moment.
    if (this.map && !known) this.selected = null;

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

    this.derive();

    if (hass.connected === false) this.scan.disconnected();
    this.scan.observe(this.map?.scannedAt ?? null);
    this.sayScan();
  }

  /** Here and not in the visible message, which nobody hears behind an open dialog. */
  private sayScan(): void {
    const { status } = this.scan;
    if (status === this.heard) return;
    this.heard = status;
    const { t, number } = this.i18n;
    if (status === 'idle') this.say(t('new_map', { count: number(this.devices.length) }));
    else this.say(t(status === 'scanning' ? 'scanning' : `scan_${status}`));
  }

  protected override updated(): void {
    const dialog = this.detailsDialog;
    if (dialog && dialog.open !== this.detailsOpen) {
      if (this.detailsOpen) showModal(dialog);
      else dialog.close();
    }
    releasePage();
    this.restoreFocus();
  }

  private get stops(): HTMLElement[] {
    return [...(this.shadowRoot?.querySelectorAll<HTMLElement>('[data-focus]') ?? [])];
  }

  private rememberFocus(
    key = (this.shadowRoot?.activeElement as HTMLElement | null)?.dataset.focus,
  ): void {
    const keys = this.stops.map(({ dataset }) => dataset.focus as string);
    const at = key === undefined ? -1 : keys.indexOf(key);
    this.focused = keys[at] ?? null;
    // The neighbours, first the ones before.
    const near = at < 0 ? [] : [...keys.slice(0, at).reverse(), ...keys.slice(at + 1)];
    this.refuge = this.focused ? [...this.refuge, ...near] : [];
  }

  /** Reordering a list can drop the focus, and its control can disappear. */
  private restoreFocus(): void {
    const { focused, refuge } = this;
    this.refuge = [];
    if (!focused || this.shadowRoot?.activeElement) return;
    const stops = new Map(this.stops.map((element) => [element.dataset.focus, element]));
    for (const key of [focused, ...refuge]) {
      const target = stops.get(key);
      target?.focus({ preventScroll: key === focused });
      // Controls behind an open dialog do not take the focus.
      if (target && this.shadowRoot?.activeElement === target) return;
    }
  }

  /**
   * The browser scrolls a control into the window if it is outside, but it does not notice the bar
   * at the bottom of the card and the header of the dashboard.
   */
  private onFocus(event: Event): void {
    const target = event.target as HTMLElement;
    if (!target.matches(':is(.main, .chevron, .tool button):focus-visible')) return;
    const { top, bottom } = target.getBoundingClientRect();
    const bar = this.shadowRoot?.querySelector('.selection')?.getBoundingClientRect();
    const covered = bar !== undefined && bottom > bar.top && top < bar.bottom;
    if (covered || top < DASHBOARD_HEADER) target.scrollIntoView({ block: 'center' });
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
    if (!hass || this.scan.status === 'scanning') return;
    this.clear();
    const call = hass.callService.bind(hass);
    void this.scan.start(this.map?.scannedAt ?? null, async () => {
      if (this.mode === 'sensor' && this.provides(this.buttonId)) {
        return call('input_button', 'press', { entity_id: this.buttonId });
      }
      // In live mode the subscription must exist before the answer arrives.
      await this.live?.start();
      this.liveError = false;
      this.changed();
      return requestScan(call, this.config.base_topic);
    });
  }

  private toggle(id: string): void {
    if (!this.collapsed.delete(id)) this.collapsed.add(id);
    this.changed();
  }

  private derive(): void {
    const { tree } = this;
    if (!tree) {
      this.devices = [];
      this.problems = [];
      this.filtered = this.visible = null;
      this.found = [];
      return;
    }
    const { stale_after: staleAfter, battery_low: batteryLow, thresholds } = this.config;
    const scannedAt = this.map?.scannedAt ?? null;
    const limits = { now: Date.now(), scannedAt, staleAfter, batteryLow, thresholds };
    this.devices = listDevices(tree, this.data, limits);
    this.problems = diagnose(tree, this.devices, findProblems(this.devices, limits), batteryLow);

    const problem = this.problems.find(({ kind }) => kind === this.openProblem);
    // A solved problem no longer filters.
    if (!problem) this.openProblem = null;
    const areaOf = this.areaLookup();
    const kindOf = (id: string): string => this.data.get(id)?.kind ?? '';
    const { t, locale } = this.i18n;
    // An area or kind that no longer exists does not filter.
    const ids = this.devices.map(({ node }) => node.id);
    if (!ids.some((id) => areaOf(id) === this.area)) this.area = null;
    if (!ids.some((id) => kindOf(id) === this.kind)) this.kind = null;

    const affected =
      problem &&
      new Set(problem.findings.concat(problem.covered).map(({ device }) => device.node.id));
    const inArea = ({ node }: Device): boolean =>
      this.area === null || areaOf(node.id) === this.area;
    const ofKind = ({ node }: Device): boolean =>
      this.kind === null || kindOf(node.id) === this.kind;
    const pass = (devices: Device[]): Device[] => applyFilters(devices, this.filters, thresholds);

    // Each number says what is left after a tap, so it counts with all the other filters.
    this.areas = choices(
      this.devices,
      areaOf,
      (area) => area || t('no_area'),
      (group) => pass(group.filter(ofKind)).length,
      locale,
    );
    this.kinds = choices(
      this.devices,
      kindOf,
      (kind) => t(`kind_${(kind || 'other') as DeviceKind | 'other'}`),
      (group) => pass(group.filter(inArea)).length,
      locale,
    );
    const chosen = this.devices.filter((device) => inArea(device) && ofKind(device));
    this.counts = countFilters(chosen, this.filters, thresholds);

    if (!problem && this.area === null && this.kind === null && this.filters.size === 0)
      this.filtered = this.visible = null;
    else {
      // An open problem and the filters replace each other.
      const rest = affected
        ? this.devices.filter(({ node }) => affected.has(node.id))
        : pass(chosen);
      this.filtered = rest.map(({ node }) => node.id);
      this.visible = withPaths(tree, this.filtered);
      if (this.reveal) for (const id of this.visible) this.collapsed.delete(id);
    }
    this.reveal = false;
    this.found = this.find();
  }

  private areaLookup(): (id: string) => string {
    const hass = this.hass;
    const info = hass ? readDeviceInfo(hass.devices, hass.areas) : new Map();
    return (id) => info.get(id)?.area ?? '';
  }

  /** The search looks at what the filters leave. */
  private find(): string[] {
    const hass = this.hass;
    if (!hass || !this.query.trim()) return [];
    const info = readDeviceInfo(hass.devices, hass.areas);
    const { filtered } = this;
    return search(
      filtered ? this.devices.filter(({ node }) => filtered.includes(node.id)) : this.devices,
      ({ node }) => [node.name, info.get(node.id)?.area, info.get(node.id)?.model],
      this.query,
    );
  }

  private say(text: string): void {
    clearTimeout(this.silence);
    // The same text twice is no change, so nobody would hear it. A space at the end makes it one.
    this.announcement = text === this.announcement ? `${text}\u00a0` : text;
    // Later it would only be in the way of somebody who reads line by line.
    this.silence = setTimeout(() => {
      this.announcement = '';
      this.changed();
    }, 5000);
    this.changed();
  }

  private sayResult(): void {
    this.derive();
    this.say(this.resultText);
  }

  private filterChanged(): void {
    this.selected = null;
    this.reveal = true;
    this.sayResult();
  }

  private toggleProblem(kind: ProblemKind): void {
    const open = this.openProblem === kind;
    this.clear();
    if (!open) this.openProblem = kind;
    this.filterChanged();
  }

  private resetFilters(): void {
    this.filters.clear();
    this.area = null;
    this.kind = null;
  }

  private toggleFilter(filter: Filter): void {
    if (!this.filters.delete(filter)) this.filters = withFilter(this.filters, filter);
    this.openProblem = null;
    this.filterChanged();
  }

  private select(id: string): void {
    if (this.tree) for (const parent of pathTo(this.tree, id)) this.collapsed.delete(parent);
    this.selected = id;
    this.changed();
  }

  private rowOf(id: string): HTMLElement | null | undefined {
    return this.shadowRoot?.querySelector<HTMLElement>(`[data-focus="m:${CSS.escape(id)}"]`);
  }

  private async showDevice(id: string): Promise<void> {
    if (this.visible && !this.visible.has(id)) this.resetFilters();
    this.select(id);
    await this.focusRow(id);
  }

  private async focusRow(id: string): Promise<void> {
    await this.updateComplete;
    const row = this.rowOf(id);
    row?.focus({ preventScroll: true });
    row?.scrollIntoView({ block: 'center' });
  }

  /** Selects a match. The focus stays where it is. */
  private showMatch(id: string | undefined, delay: number): void {
    clearTimeout(this.jump);
    if (id === undefined) {
      this.selected = null;
      this.changed();
      return;
    }
    this.select(id);
    this.jump = setTimeout(() => this.rowOf(id)?.scrollIntoView({ block: 'nearest' }), delay);
  }

  private setQuery(query: string): void {
    this.query = query;
    if (query.trim()) this.openProblem = null;
    this.derive();
    // The page must not jump with every letter.
    this.showMatch(this.found[0], 400);
    clearTimeout(this.typing);
    this.typing = setTimeout(() => this.sayResult(), 400);
  }

  private nextMatch(): void {
    const matches = this.found;
    if (matches.length === 0) return;
    const current = this.selected === null ? -1 : matches.indexOf(this.selected);
    const next = (current + 1) % matches.length;
    const id = matches[next];
    this.showMatch(id, 0);
    const { t, number } = this.i18n;
    const name = this.devices.find(({ node }) => node.id === id)?.node.name ?? '';
    this.say(t('position', { name, count: number(next + 1), total: number(matches.length) }));
  }

  private openPanel(name: PanelName): void {
    const panel = this.shadowRoot?.querySelector<HTMLDialogElement>(`dialog.${name}`);
    if (!panel || panel.open) return;
    showModal(panel);
    // On a touch screen, the keyboard would cover the filters.
    const field = matchMedia('(pointer: coarse)').matches ? null : panel.querySelector('input');
    (field ?? panel.querySelector('h2'))?.focus();
  }

  private closePanel(): void {
    const name = this.openedPanel?.dataset.name;
    this.openedPanel?.close();
    // Not every browser focuses a button on click, so the dialog cannot always restore it. The
    // button for problems is gone once the last one is solved.
    const button = (kind?: string) =>
      this.shadowRoot?.querySelector<HTMLElement>(`[data-focus="open-${kind}"]`);
    (button(name) ?? button('filters'))?.focus({ preventScroll: true });
  }

  /** Leads from the panel to the current match, or to the first device the filters leave. */
  private async showResult(): Promise<void> {
    const { found, selected } = this;
    const searching = this.query.trim() !== '';
    const id = searching
      ? (found.find((match) => match === selected) ?? found[0])
      : this.filtered?.[0];
    if (id === undefined && (searching || this.filtered)) return;
    clearTimeout(this.jump);
    this.closePanel();
    if (id === undefined) return;
    if (searching) this.select(id);
    else {
      this.reveal = true;
      this.changed();
    }
    await this.focusRow(id);
  }

  private onPanelKey(event: KeyboardEvent): void {
    if (event.key !== 'Escape' || event.isComposing) return;
    // Otherwise the search field would lose its text, or the card would reset everything.
    event.preventDefault();
    event.stopPropagation();
    this.closePanel();
  }

  private get filterCount(): number {
    return (
      this.filters.size +
      [this.area !== null, this.kind !== null, this.query.trim() !== ''].filter(Boolean).length
    );
  }

  private get active(): boolean {
    return this.selected !== null || this.filtered !== null || this.query !== '';
  }

  private openDetails(id: string): void {
    this.selected = id;
    this.detailsOpen = true;
    this.lastBattery = null;
    this.changed();
    const data = this.data.get(id);
    if (!this.hass || !data?.unavailable || !data.batteryEntity) return;
    loadLastBattery(this.hass.callWS.bind(this.hass), data.batteryEntity, Date.now()).then(
      (level) => {
        if (this.selected !== id) return;
        this.lastBattery = level;
        this.changed();
      },
      () => {
        // Without history, the details show no last level.
      },
    );
  }

  private closeDetails(): void {
    // The close event comes late. By then, the details may be open again.
    if (this.detailsDialog?.open) return;
    this.detailsOpen = false;
    this.changed();
  }

  /** Dialogs of Home Assistant would open behind this one, so it closes first. */
  private leaveDetails(next: () => void): void {
    // The close event comes later. An update before it must not open the dialog again.
    this.detailsOpen = false;
    this.detailsDialog?.close();
    next();
  }

  /** The user wants everything back. */
  private reset(): void {
    this.clear();
    this.sayResult();
  }

  private clear(): void {
    clearTimeout(this.jump);
    clearTimeout(this.typing);
    this.selected = null;
    this.query = '';
    this.resetFilters();
    this.openProblem = null;
    this.changed();
  }

  /** From the bar at the bottom, which is gone afterwards. */
  private clearFromBar(): void {
    const origin = this.openProblem ? 'open-problems' : 'open-filters';
    this.refuge = this.selected ? [`m:${this.selected}`, origin] : [origin];
    this.reset();
  }

  private openDevicePage(deviceId: string): void {
    history.pushState(null, '', `/config/devices/device/${deviceId}`);
    window.dispatchEvent(new CustomEvent('location-changed', { detail: { replace: false } }));
  }

  private onKey(event: KeyboardEvent): void {
    // `detailsOpen` follows only after the dialog has closed.
    if (event.key !== 'Escape' || this.detailsDialog?.open || !this.active) return;
    event.preventDefault();
    event.stopPropagation();
    if ((event.target as Element).closest('.selection')) this.clearFromBar();
    else this.reset();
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
    if (this.scan.status === 'scanning') {
      return html`<div class="empty"><p>${t('first_scan')}</p></div>`;
    }
    const sensor = this.sensorId;
    if (sensor && this.hass?.states[sensor]?.state === 'unavailable') {
      return html`<div class="empty"><p>${t('not_ready', { entity: sensor })}</p></div>`;
    }
    return html`<div class="empty">
      <p><strong>${t('no_map')}</strong></p>
      <p>${t(this.canScan() ? 'no_map_scan' : 'no_map_wait')}</p>
    </div>`;
  }

  private details(tree: MeshTree, now: number) {
    const { i18n, map, selected } = this;
    const node = map?.nodes.find(({ id }) => id === selected);
    if (!this.detailsOpen || !node) return nothing;
    const data = this.data.get(node.id);
    const entry = findEntry(tree, node.id);
    const way = entry ? [...pathTo(tree, node.id), node.id] : [];
    const info = this.hass && readDeviceInfo(this.hass.devices, this.hass.areas).get(node.id);
    const entity = data?.mainEntity;
    return renderDetails({
      i18n,
      now,
      thresholds: this.config.thresholds,
      device: describeDevice(node, entry, data, {
        now,
        scannedAt: map?.scannedAt ?? null,
        staleAfter: this.config.stale_after,
      }),
      info,
      temperature: data?.temperature ?? null,
      humidity: data?.humidity ?? null,
      way: way.flatMap((id) => {
        const stop = map?.nodes.find((other) => other.id === id);
        return stop ? [{ name: stop.name, icon: deviceIcon(stop, this.data.get(id)) }] : [];
      }),
      causes: this.problems.flatMap(({ findings, covered }) =>
        [...findings, ...covered]
          .filter(({ device }) => device.node.id === node.id)
          .flatMap(({ causes }) => causes.map((cause) => explain(i18n, cause))),
      ),
      lastBattery: this.lastBattery,
      collapsed: entry && entry.children.length > 0 ? this.collapsed.has(node.id) : null,
      close: () => this.leaveDetails(() => {}),
      toggle: () => this.leaveDetails(() => this.toggle(node.id)),
      moreInfo: entity ? () => this.leaveDetails(() => this.openEntity(entity)) : null,
      devicePage:
        info && this.hass?.user?.is_admin
          ? () => this.leaveDetails(() => this.openDevicePage(info.deviceId))
          : null,
    });
  }

  /** How many devices the search and the filters leave. */
  private get left(): number {
    if (this.query.trim()) return this.found.length;
    return (this.filtered ?? this.devices).length;
  }

  private get resultText(): string {
    return this.left === 0 && this.query.trim() ? this.i18n.t('no_match') : this.countText;
  }

  private get countText(): string {
    const { t, number } = this.i18n;
    return t('filtered', { count: number(this.left), total: number(this.devices.length) });
  }

  private tool(
    name: 'scan' | PanelName,
    options: {
      icon: string;
      label: string;
      run: () => void;
      count?: number;
      description?: string;
      on?: boolean;
      busy?: boolean;
    },
  ) {
    const { count = 0, description, busy } = options;
    const panel = name !== 'scan';
    // The number is outside the button, because it is a description and not part of the name.
    return html`<div class="tool">
      <button
        type="button"
        class="${panel ? `open-${name}` : name} ${options.on ? 'on' : ''}"
        data-focus=${panel ? `open-${name}` : name}
        aria-label=${options.label}
        title=${options.label}
        aria-haspopup=${panel ? 'dialog' : nothing}
        aria-describedby=${description ? `${name}-count` : nothing}
        aria-disabled=${busy === undefined ? nothing : String(busy)}
        @click=${options.run}
      >
        <ha-icon class=${busy ? 'spin' : ''} .icon=${options.icon} aria-hidden="true"></ha-icon>
      </button>
      ${
        count > 0
          ? html`<span class="badge" aria-hidden="true">${this.i18n.number(count)}</span>`
          : nothing
      }
      ${description ? html`<span id="${name}-count" hidden>${description}</span>` : nothing}
    </div>`;
  }

  /** Problems come first, because the button only exists if there are any. */
  private tools(empty: boolean) {
    const { t, plural, list } = this.i18n;
    const scanning = this.scan.status === 'scanning';
    const problems = this.problems.reduce((sum, { findings }) => sum + findings.length, 0);
    const chosen = this.openProblem !== null;
    const filters = this.filterCount;
    return html`<div class="tools">
      ${
        empty || problems === 0
          ? nothing
          : this.tool('problems', {
              icon: chosen ? 'mdi:alert' : 'mdi:alert-outline',
              label: t('problems'),
              run: () => this.openPanel('problems'),
              count: problems,
              description: list([
                plural('found', problems),
                ...(chosen ? [plural('active', 1)] : []),
              ]),
              on: chosen,
            })
      }
      ${
        this.canScan()
          ? this.tool('scan', {
              icon: 'mdi:refresh',
              label: t(scanning ? 'scanning' : 'scan'),
              run: () => this.startScan(),
              busy: scanning,
            })
          : nothing
      }
      ${
        empty
          ? nothing
          : this.tool('filters', {
              // A funnel, as in the WiFi Tree Card. The lines of filter-variant look like sorting.
              icon: 'mdi:filter-outline',
              label: t('search_filter'),
              run: () => this.openPanel('filters'),
              count: filters,
              ...(filters > 0 ? { description: plural('active', filters) } : {}),
              on: filters > 0,
            })
      }
    </div>`;
  }

  /** The position among the matches of the search, and the way to the next one. */
  private nextButton() {
    const { t, number } = this.i18n;
    const current = this.selected === null ? 0 : this.found.indexOf(this.selected) + 1;
    return html`${
      current > 0
        ? html`<b class="count">${number(current)} / ${number(this.found.length)}</b>`
        : nothing
    }
      <button
        type="button"
        data-focus="next"
        aria-label=${t('next_match')}
        @click=${() => this.nextMatch()}
      >
        <ha-icon icon="mdi:chevron-down" aria-hidden="true"></ha-icon>
      </button>`;
  }

  private onPress(event: Event): void {
    this.pressedBeside = event.target === event.currentTarget;
  }

  /** A click on the backdrop hits the dialog itself. */
  private isBeside(event: Event): boolean {
    return this.pressedBeside && event.target === event.currentTarget;
  }

  private panel(name: PanelName, content: unknown) {
    return html`<dialog
      class="panel ${name}"
      data-name=${name}
      aria-labelledby="${name}-title"
      @keydown=${(event: KeyboardEvent) => this.onPanelKey(event)}
      @pointerdown=${(event: Event) => this.onPress(event)}
      @click=${(event: Event) => {
        if (this.isBeside(event)) this.closePanel();
      }}
    >
      ${content}
    </dialog>`;
  }

  private panels() {
    const shared: PanelContext = {
      i18n: this.i18n,
      left: this.left,
      result: this.countText,
      announcement: this.announcement,
      clear: () => this.reset(),
      close: () => this.closePanel(),
      show: () => void this.showResult(),
    };
    const choose = (name: 'area' | 'kind') => (value: string | null) => {
      this[name] = value;
      this.openProblem = null;
      this.filterChanged();
    };
    return html`${this.panel(
      'problems',
      renderProblems({
        ...shared,
        problems: this.problems,
        open: this.openProblem,
        filtersOn: this.filterCount > 0,
        toggle: (kind) => this.toggleProblem(kind),
        showDevice: (id) => {
          this.closePanel();
          void this.showDevice(id);
        },
      }),
    )}
    ${this.panel(
      'filters',
      renderFilters({
        ...shared,
        query: this.query,
        filters: this.filters,
        counts: this.counts,
        areas: this.areas,
        kinds: this.kinds,
        area: this.area,
        kind: this.kind,
        problemOpen: this.openProblem !== null,
        chooseArea: choose('area'),
        chooseKind: choose('kind'),
        search: (query) => this.setQuery(query),
        toggle: (filter) => this.toggleFilter(filter),
      }),
    )}`;
  }

  protected override render() {
    if (!this.hass) return nothing;
    const { i18n, map, tree } = this;
    const { t } = i18n;
    const now = Date.now();
    const status = this.scan.status;
    const scanning = status === 'scanning';
    const scannedAt = map?.scannedAt ?? null;
    const selected = map?.nodes.find(({ id }) => id === this.selected);
    const empty = !map || map.nodes.length === 0;

    return html`<ha-card
      lang=${i18n.language}
      dir="ltr"
      @keydown=${(event: KeyboardEvent) => this.onKey(event)}
      @focusin=${(event: Event) => this.onFocus(event)}
    >
      <header>
        <div class="heading">
          <h2>${this.config.title ?? t('title')}</h2>
          ${
            scanning || scannedAt !== null
              ? html`<div class="time">${
                  scanning ? t('scanning') : t('scanned', { time: i18n.dateTime(scannedAt ?? 0) })
                }</div>`
              : nothing
          }
        </div>
        ${this.tools(empty)}
      </header>
      <div class="sr" role="status">${this.announcement}</div>
      <div>
        ${
          status === 'timeout' || status === 'error' || status === 'disconnected'
            ? this.message('warn', t(`scan_${status}`))
            : nothing
        }
        ${this.liveError ? this.message('warn', t('live_error')) : nothing}
      </div>
      ${
        scannedAt !== null && now - scannedAt > OLD_MAP
          ? this.message('warn', t(this.canScan() ? 'old_map' : 'old_map_wait'))
          : nothing
      }
      ${
        empty || !tree
          ? this.empty()
          : html`${this.filtered?.length === 0 ? this.message('info', t('no_filter_match')) : nothing}
            ${renderList(
              {
                i18n,
                now,
                scannedAt,
                staleAfter: this.config.stale_after,
                thresholds: this.config.thresholds,
                data: this.data,
                collapsed: this.collapsed,
                selected: selected?.id ?? null,
                matches: new Set(this.found),
                visible: this.visible,
                path: selected ? new Set([...pathTo(tree, selected.id), selected.id]) : null,
                toggle: (id) => this.toggle(id),
                open: (id) => this.openDetails(id),
              },
              tree,
            )}
            ${
              map.nodes.some((node) => node.type === 'router')
                ? this.message('info', t('estimated'))
                : nothing
            }
            ${
              this.active
                ? html`<div class="selection">
                    <span>${
                      selected ? t('path_of', { name: selected.name }) : this.resultText
                    }</span>
                    ${this.found.length > 1 ? this.nextButton() : nothing}
                    <button type="button" data-focus="clear" @click=${() => this.clearFromBar()}>
                      ${t('clear')}
                    </button>
                  </div>`
                : nothing
            }
            ${this.panels()}
            <dialog
              class="details"
              aria-labelledby="details-title"
              @close=${() => this.closeDetails()}
              @pointerdown=${(event: Event) => this.onPress(event)}
              @click=${(event: Event) => {
                if (this.isBeside(event)) this.leaveDetails(() => {});
              }}
            ><div class="sr" role="status">${this.announcement}</div>
              ${this.details(tree, now)}</dialog>`
      }
    </ha-card>`;
  }

  static override styles = [
    listStyles,
    detailsStyles,
    panelStyles,
    filterStyles,
    problemStyles,
    css`
      :host {
        display: block;
        /* The colours of the theme alone are too weak for thin shapes, in particular orange on
           white. A part of the text colour makes them darker in light themes and lighter in dark
           ones. */
        --ztc-accent: color-mix(
          in srgb,
          var(--primary-color, #03a9f4) 75%,
          var(--primary-text-color, #212121)
        );
        --ztc-warning: color-mix(
          in srgb,
          var(--warning-color, #ffa600) 70%,
          var(--primary-text-color, #212121)
        );
        /* Some themes have translucent cards. What lies on top of something else puts the page
           colour below the card colour, and Canvas below both, so that nothing shines through. */
        --ztc-page: linear-gradient(
          var(--primary-background-color, #fafafa),
          var(--primary-background-color, #fafafa)
        );
        --ztc-surface: linear-gradient(
            var(--card-background-color, #fff),
            var(--card-background-color, #fff)
          ),
          var(--ztc-page);
        /* The same variable as the dialogs of Home Assistant. */
        --ztc-dialog: linear-gradient(
            var(--ha-dialog-surface-background, var(--card-background-color, #fff)),
            var(--ha-dialog-surface-background, var(--card-background-color, #fff))
          ),
          var(--ztc-page);
      }
      /* Forced colours replace colours, but not images. */
      @media (forced-colors: active) {
        :host {
          --ztc-surface: none;
          --ztc-dialog: none;
        }
      }
      ha-card {
        display: block;
        padding: 8px;
        /* Not hidden: that would keep the selection bar from sticking. */
        overflow: clip;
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
        line-height: 1.4;
      }
      .time {
        font-size: 12px;
        color: var(--secondary-text-color, #5f6368);
      }
      .tools {
        display: flex;
        gap: 8px;
      }
      .tool {
        position: relative;
      }
      .tool button {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 44px;
        height: 44px;
        border-radius: 50%;
        background: color-mix(in srgb, var(--primary-color, #03a9f4) 16%, transparent);
      }
      .tool .open-problems {
        background: color-mix(in srgb, var(--warning-color, #ffa600) 24%, transparent);
      }
      /* Outside, because the ring of an active button is inside. */
      .tool button:focus-visible {
        outline-offset: 2px;
      }
      .tool .on {
        box-shadow: inset 0 0 0 2px var(--ztc-accent);
      }
      .tool .open-problems.on {
        box-shadow: inset 0 0 0 2px var(--ztc-warning);
      }
      .badge {
        position: absolute;
        pointer-events: none;
        top: -4px;
        right: -4px;
        box-sizing: border-box;
        display: flex;
        align-items: center;
        justify-content: center;
        min-width: 20px;
        min-height: 20px;
        padding: 0 5px;
        border-radius: 10px;
        font-size: 12px;
        font-weight: 500;
        line-height: 1;
        color: var(--primary-background-color, #fafafa);
        background: var(--primary-text-color, #212121);
      }
      /* Also readable if the theme makes the page translucent. */
      @supports (color: rgb(from red r g b / 1)) {
        .badge {
          color: rgb(from var(--primary-background-color, #fafafa) r g b / 1);
        }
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
        line-height: 1.385;
        --mdc-icon-size: 18px;
      }
      .message ha-icon {
        flex: none;
      }
      .warn ha-icon {
        color: var(--ztc-warning);
      }
      .selection {
        position: sticky;
        bottom: 8px;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
        margin: 8px;
        padding: 0 0 0 12px;
        border-radius: 12px;
        border: 1px solid var(--divider-color, #c7c7c7);
        background-color: Canvas;
        background-image: var(--ztc-surface);
        font-size: 13px;
        line-height: 1.385;
      }
      .selection span {
        /* The buttons move to a second line before the text gets narrower than this. */
        flex: 1 1 9em;
        min-width: 0;
        padding: 4px 0;
        overflow-wrap: anywhere;
      }
      .selection button {
        min-width: 44px;
        min-height: 44px;
        padding: 0 12px;
        font-weight: 500;
      }
      .empty {
        padding: 8px;
        /* For long entity IDs. */
        overflow-wrap: anywhere;
      }
      /* A phone held sideways or 400 % zoom: the bar would cover too much of the list. */
      @media (max-height: 400px) {
        .selection {
          position: static;
        }
      }
      /* Backgrounds and shadows are gone, so borders and outlines take over. */
      @media (forced-colors: active) {
        .tool button,
        .badge {
          border: 1px solid ButtonBorder;
        }
        .tool .on {
          border: 3px solid Highlight;
        }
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
    // Read when the picker opens. The page has its language by then.
    get description() {
      return localizer(pageLanguage()).t('card_description');
    },
  });
}
