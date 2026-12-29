import { css, html, nothing, type TemplateResult } from 'lit';
import type { Localizer } from './i18n';
import { type Choice, FILTERS, type Filter } from './model/search';

export interface SearchContext {
  i18n: Localizer;
  query: string;
  /** Number of matches, and which of them is selected, counted from 1. */
  matches: number;
  current: number;
  filters: ReadonlySet<Filter>;
  counts: Record<Filter, number>;
  areas: Choice[];
  kinds: Choice[];
  /** The chosen area and kind. Null: all. */
  area: string | null;
  kind: string | null;
  search(query: string): void;
  next(): void;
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
  const label = i18n.t(`by_${name}`);
  const current = options.find(({ value }) => value === chosen)?.label ?? label;
  // The select lies invisibly on top of the chip: it keeps the list of the phone and its font
  // size, while the chip is only as wide as its text.
  return html`<div class="chip dropdown ${chosen === null ? '' : 'on'}">
    <select
      data-focus="d:${name}"
      aria-label=${label}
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
    <span aria-hidden="true">
      <b>${current}</b><ha-icon icon="mdi:chevron-down"></ha-icon>
    </span>
  </div>`;
}

export function renderSearch(ctx: SearchContext): TemplateResult {
  const { i18n } = ctx;
  const label = i18n.t('search');
  const count =
    ctx.matches === 0
      ? i18n.t('no_match')
      : `${i18n.number(ctx.current)} / ${i18n.number(ctx.matches)}`;
  return html`<search class="search">
    <div class="field">
      <input
        type="search"
        data-focus="search"
        autocomplete="off"
        aria-label=${label}
        placeholder=${label}
        .value=${ctx.query}
        @input=${(event: InputEvent) => ctx.search((event.target as HTMLInputElement).value)}
        @keydown=${(event: KeyboardEvent) => {
          if (event.key === 'Enter') ctx.next();
        }}
      />
      <span class="count" aria-live="polite">${ctx.query.trim() ? count : nothing}</span>
      ${
        ctx.matches > 1
          ? html`<button
              type="button"
              class="next"
              data-focus="next"
              aria-label=${i18n.t('next_match')}
              @click=${ctx.next}
            >
              <ha-icon icon="mdi:chevron-down" aria-hidden="true"></ha-icon>
            </button>`
          : nothing
      }
    </div>
    <div class="chips filters" role="group" aria-label=${i18n.t('filters')}>
      ${dropdown(i18n, 'area', ctx.areas, ctx.area, ctx.chooseArea)}
      ${dropdown(i18n, 'kind', ctx.kinds, ctx.kind, ctx.chooseKind)}
      ${FILTERS.map(
        (filter) => html`<button
          type="button"
          class="chip filter"
          data-focus="f:${filter}"
          aria-pressed=${ctx.filters.has(filter) ? 'true' : 'false'}
          ?disabled=${ctx.counts[filter] === 0 && !ctx.filters.has(filter)}
          @click=${() => ctx.toggle(filter)}
        >
          <span>${i18n.plural(`filter_${filter}`, ctx.counts[filter])}</span>
        </button>`,
      )}
    </div>
  </search>`;
}

export const searchStyles = css`
  .search {
    display: block;
    margin: 0 8px 8px;
  }
  .field {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  input {
    flex: 1;
    min-width: 0;
    min-height: 44px;
    box-sizing: border-box;
    padding: 0 12px;
    border: 1px solid var(--secondary-text-color, #5f6368);
    border-radius: 12px;
    /* Phones zoom in on smaller text. */
    font: inherit;
    font-size: 16px;
    color: inherit;
    background: transparent;
  }
  input::placeholder {
    color: var(--secondary-text-color, #5f6368);
    opacity: 1;
  }
  input:focus-visible {
    outline: 2px solid var(--primary-color, #03a9f4);
    outline-offset: -2px;
  }
  .dropdown {
    position: relative;
    display: flex;
    align-items: center;
    max-width: 100%;
  }
  .dropdown select {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    margin: 0;
    opacity: 0;
    cursor: pointer;
    /* Phones zoom in on smaller text. */
    font-size: 16px;
    color: var(--primary-text-color, #212121);
    background: var(--card-background-color, #fff);
  }
  .dropdown span {
    display: flex;
    align-items: center;
    min-width: 0;
    padding-right: 4px;
    --mdc-icon-size: 18px;
  }
  .dropdown b {
    overflow: hidden;
    font-weight: inherit;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .dropdown select:focus-visible + span {
    outline: 2px solid var(--primary-color, #03a9f4);
    outline-offset: 2px;
  }
  .count {
    font-size: 13px;
  }
  .next {
    flex: 0 0 44px;
    height: 44px;
  }
  .filters {
    margin-top: 4px;
  }
  .filter span,
  .dropdown span {
    box-shadow: inset 0 0 0 1px var(--divider-color, #c7c7c7);
  }
  .filter:disabled {
    opacity: 0.5;
    cursor: default;
  }
  .filter[aria-pressed='true'] span,
  .dropdown.on span {
    background: color-mix(in srgb, var(--primary-color, #03a9f4) 20%, transparent);
    box-shadow: inset 0 0 0 2px var(--primary-color, #03a9f4);
  }
`;
