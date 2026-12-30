import { css, html, nothing, type TemplateResult } from 'lit';
import type { Localizer } from './i18n';
import type { Choice, Filter } from './model/search';
import { type PanelContext, renderPanel } from './panel';

export interface FilterContext extends PanelContext {
  query: string;
  filters: ReadonlySet<Filter>;
  counts: Record<Filter, number>;
  areas: Choice[];
  kinds: Choice[];
  /** The chosen area and kind. Null: all. */
  area: string | null;
  kind: string | null;
  /** An entry of the problems filters the tree. A choice here replaces it. */
  problemOpen: boolean;
  search(query: string): void;
  toggle(filter: Filter): void;
  chooseArea(area: string | null): void;
  chooseKind(kind: string | null): void;
}

/** An empty value stands for devices without one, so "all" needs a value of its own. */
const ALL = '*';

function dropdown(
  i18n: Localizer,
  name: 'area' | 'kind',
  options: Choice[],
  chosen: string | null,
  choose: (value: string | null) => void,
): TemplateResult {
  return html`<h3 id="by-${name}">${i18n.t(`by_${name}`)}</h3>
    <div class="dropdown ${chosen === null ? '' : 'on'}">
      <select
        data-focus="d:${name}"
        aria-labelledby="by-${name}"
        @change=${(event: Event) => {
          const { value } = event.target as HTMLSelectElement;
          choose(value === ALL ? null : value);
        }}
      >
        <option value=${ALL} .selected=${chosen === null}>${i18n.t(`all_${name}`)}</option>
        ${options.map(
          ({ value, label, count }) => html`<option
            value=${value}
            .selected=${chosen === value}
            ?disabled=${count === 0 && chosen !== value}
          >
            ${label} (${i18n.number(count)})
          </option>`,
        )}
      </select>
      <ha-icon icon="mdi:chevron-down" aria-hidden="true"></ha-icon>
    </div>`;
}

function group(ctx: FilterContext, name: 'role' | 'link', filters: Filter[]): TemplateResult {
  const { i18n } = ctx;
  return html`<h3 id="by-${name}">${i18n.t(`by_${name}`)}</h3>
    <div role="group" aria-labelledby="by-${name}">
      ${filters.map((filter) => {
        const on = ctx.filters.has(filter);
        // Not `disabled`, because that would take the focus away from the filter just switched off.
        const off = ctx.counts[filter] === 0 && !on;
        return html`<button
          type="button"
          class="filter"
          data-focus="f:${filter}"
          aria-pressed=${on ? 'true' : 'false'}
          aria-disabled=${off ? 'true' : nothing}
          @click=${() => off || ctx.toggle(filter)}
        >
          <ha-icon
            .icon=${on ? 'mdi:checkbox-marked' : 'mdi:checkbox-blank-outline'}
            aria-hidden="true"
          ></ha-icon>
          <span>${i18n.plural(`filter_${filter}`, ctx.counts[filter])}</span>
        </button>`;
      })}
    </div>`;
}

export function renderFilters(ctx: FilterContext): TemplateResult {
  const { i18n } = ctx;
  const { t } = i18n;
  return renderPanel(
    ctx,
    'filters',
    t('search_filter'),
    ctx.problemOpen ? t('replaces_problem') : null,
    html`<search>
      <label for="search">${t('search_label')}</label>
      <input
        id="search"
        type="search"
        data-focus="search"
        autocomplete="off"
        enterkeyhint="search"
        placeholder=${t('search')}
        .value=${ctx.query}
        @input=${(event: InputEvent) => ctx.search((event.target as HTMLInputElement).value)}
        @keydown=${(event: KeyboardEvent) => {
          if (event.key !== 'Enter' || event.isComposing) return;
          // Otherwise the same key press would also activate the device that gets the focus.
          event.preventDefault();
          ctx.show();
        }}
      />
      ${dropdown(i18n, 'area', ctx.areas, ctx.area, ctx.chooseArea)}
      ${dropdown(i18n, 'kind', ctx.kinds, ctx.kind, ctx.chooseKind)}
      ${group(ctx, 'role', ['router', 'end_device'])}
      ${group(ctx, 'link', ['weak', 'far'])}
    </search>`,
  );
}

export const filterStyles = css`
  .panel label,
  .panel h3 {
    display: block;
    margin: 16px 0 4px;
    font-size: 14px;
    font-weight: 500;
    line-height: 1.43;
    color: var(--secondary-text-color, #5f6368);
  }
  .panel label {
    margin-top: 0;
  }
  input,
  select {
    box-sizing: border-box;
    width: 100%;
    min-height: 44px;
    margin: 0;
    padding: 0 12px;
    border: 1px solid var(--secondary-text-color, #5f6368);
    border-radius: 12px;
    font: inherit;
    /* Phones zoom in on smaller text. */
    font-size: 16px;
    color: inherit;
    background: var(--card-background-color, #fff);
  }
  input::placeholder {
    color: var(--secondary-text-color, #5f6368);
    opacity: 1;
  }
  input:focus-visible,
  select:focus-visible {
    outline: 2px solid var(--ztc-accent);
    outline-offset: 2px;
  }
  .dropdown {
    position: relative;
  }
  .dropdown select {
    appearance: none;
    padding-right: 40px;
    text-overflow: ellipsis;
    cursor: pointer;
  }
  .dropdown ha-icon {
    position: absolute;
    top: 10px;
    right: 10px;
    pointer-events: none;
  }
  .dropdown.on select {
    border-color: var(--ztc-accent);
    box-shadow: inset 0 0 0 1px var(--ztc-accent);
  }
  .filter {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    min-height: 44px;
    font-size: 14px;
    text-align: left;
  }
  .filter[aria-pressed='true'] ha-icon {
    color: var(--ztc-accent);
  }
  .filter[aria-disabled='true'] {
    cursor: default;
  }
  /* Not the button itself: its focus outline has to stay visible. */
  .filter[aria-disabled='true'] > * {
    opacity: 0.5;
  }
`;
