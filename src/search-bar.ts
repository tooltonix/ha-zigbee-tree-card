import { css, html, nothing, type TemplateResult } from 'lit';
import type { Localizer } from './i18n';
import { FILTERS, type Filter } from './model/search';

export interface SearchContext {
  i18n: Localizer;
  query: string;
  /** Number of matches, and which of them is selected, counted from 1. */
  matches: number;
  current: number;
  filters: ReadonlySet<Filter>;
  search(query: string): void;
  next(): void;
  toggle(filter: Filter): void;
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
    <div class="filters" role="group" aria-label=${i18n.t('filters')}>
      ${FILTERS.map(
        (filter) => html`<button
          type="button"
          class="filter"
          data-focus="f:${filter}"
          aria-pressed=${ctx.filters.has(filter) ? 'true' : 'false'}
          @click=${() => ctx.toggle(filter)}
        >
          ${i18n.t(`filter_${filter}`)}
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
  .count {
    font-size: 13px;
  }
  .next {
    flex: 0 0 44px;
    height: 44px;
  }
  .filters {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 8px;
    margin-top: 8px;
  }
  .filter {
    min-width: 44px;
    min-height: 44px;
    padding: 4px 12px;
    border-radius: 12px;
    font-size: 13px;
    box-shadow: inset 0 0 0 1px var(--divider-color, #c7c7c7);
  }
  .filter[aria-pressed='true'] {
    background: color-mix(in srgb, var(--primary-color, #03a9f4) 20%, transparent);
    box-shadow: inset 0 0 0 2px var(--primary-color, #03a9f4);
  }
`;
