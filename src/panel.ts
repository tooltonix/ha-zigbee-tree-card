import { css, html, nothing, type TemplateResult } from 'lit';
import type { Localizer } from './i18n';

export type PanelName = 'filters' | 'problems';

export interface PanelContext {
  i18n: Localizer;
  /** How many devices the search, the filters or the open problem leave. */
  left: number;
  /** How many of how many devices are left. */
  result: string;
  /** What a screen reader hears after an action. */
  announcement: string;
  clear(): void;
  close(): void;
  /** Closes the panel and leads to the devices. */
  show(): void;
}

/** The content of a panel. It stays rendered while the panel slides out. */
export function renderPanel(
  ctx: PanelContext,
  name: PanelName,
  title: string,
  /** What a choice in this panel would replace. Null: nothing. */
  note: string | null,
  body: TemplateResult,
): TemplateResult {
  const { i18n } = ctx;
  const { t } = i18n;
  return html`<div class="surface">
    <div class="head">
      <h2 class="heading" id="${name}-title" tabindex="-1">${title}</h2>
      <button
        type="button"
        class="close"
        data-focus="${name}-close"
        aria-label=${t('close')} @click=${ctx.close}>
        <ha-icon icon="mdi:close" aria-hidden="true"></ha-icon>
      </button>
    </div>
    <div class="body">
      ${note === null ? nothing : html`<p class="note">${note}</p>`} ${body}
    </div>
    <div class="foot">
      <div class="sr" role="status">${ctx.announcement}</div>
      <div class="result">${ctx.result}</div>
      <button type="button" class="reset" data-focus="${name}-clear" @click=${ctx.clear}>
        ${t('clear')}
      </button>
      <button
        type="button"
        class="show"
        data-focus="${name}-show"
        aria-disabled=${ctx.left === 0 ? 'true' : nothing}
        @click=${() => ctx.left === 0 || ctx.show()}
      >
        <span>${i18n.plural('show_devices', ctx.left)}</span>
      </button>
    </div>
  </div>`;
}

export const panelStyles = css`
  .panel {
    box-sizing: border-box;
    /* A strip of the page stays visible: it shows the way back. */
    width: min(360px, calc(100vw - 48px));
    max-width: none;
    height: 100vh;
    height: 100dvh;
    max-height: none;
    margin: 0 0 0 auto;
    padding: 0;
    border: 0;
    border-radius: 16px 0 0 16px;
    overflow: hidden;
    color: var(--primary-text-color, #212121);
    background-color: Canvas;
    background-image: var(--ztc-dialog);
  }
  .panel::backdrop {
    background: rgb(0 0 0 / 45%);
  }
  /* Browsers without these features open and close it without the animation. */
  @media (prefers-reduced-motion: no-preference) {
    .panel,
    .panel::backdrop {
      transition:
        transform 200ms ease-out,
        opacity 200ms ease-out,
        overlay 200ms allow-discrete,
        display 200ms allow-discrete;
    }
    .panel:not([open]) {
      transform: translateX(100%);
    }
    .panel:not([open])::backdrop {
      opacity: 0;
    }
    @starting-style {
      .panel[open] {
        transform: translateX(100%);
      }
      .panel[open]::backdrop {
        opacity: 0;
      }
    }
  }
  .surface {
    /* The hidden status text scrolls along instead of making the dialog higher. */
    position: relative;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    height: 100%;
    padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) 0;
  }
  .panel .head {
    padding: 16px 16px 0;
  }
  .panel h2:focus {
    outline: none;
  }
  .body {
    flex: 1;
    min-height: 0;
    padding: 8px 16px 16px;
    overflow-y: auto;
    overscroll-behavior: contain;
  }
  .note {
    margin: 0 0 12px;
    font-size: 13px;
    line-height: 1.385;
    color: var(--secondary-text-color, #5f6368);
  }
  .foot {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 8px;
    padding: 12px 16px 16px;
    border-top: 1px solid var(--divider-color, #c7c7c7);
  }
  .result {
    flex: 0 0 100%;
    font-size: 13px;
    line-height: 1.385;
  }
  .foot button {
    min-height: 44px;
    padding: 0 12px;
    font-weight: 500;
  }
  /* A phone held sideways or 400 % zoom: everything scrolls together. */
  @media (max-height: 400px) {
    .surface {
      overflow-y: auto;
    }
    .panel .body {
      flex: none;
      overflow: visible;
    }
  }
  .foot .show {
    flex: 1;
    border-radius: 22px;
    background: color-mix(in srgb, var(--primary-color, #03a9f4) 16%, transparent);
  }
  .show[aria-disabled='true'] {
    cursor: default;
  }
  /* Not the button itself: its focus outline has to stay visible. */
  .show[aria-disabled='true'] span {
    opacity: 0.5;
  }
  @media (forced-colors: active) {
    .panel,
    .foot .show {
      border: 1px solid CanvasText;
    }
  }
`;
