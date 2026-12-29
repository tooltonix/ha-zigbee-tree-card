import { css, html, nothing, type TemplateResult } from 'lit';
import type { Localizer } from './i18n';
import type { Device, Problem, ProblemKind } from './model/insights';

export interface SummaryContext {
  i18n: Localizer;
  open: ProblemKind | null;
  toggle(kind: ProblemKind): void;
  /** Leads to the row of a device. */
  show(id: string): void;
}

function affected(ctx: SummaryContext, items: Device[]): TemplateResult {
  return html`<ul class="affected">
    ${items.map(
      ({ node }) => html`<li>
        <button type="button" data-focus="p:${node.id}" @click=${() => ctx.show(node.id)}>
          <span class="label">${node.name}</span>
          <ha-icon icon="mdi:chevron-right" aria-hidden="true"></ha-icon>
        </button>
      </li>`,
    )}
  </ul>`;
}

export function renderSummary(ctx: SummaryContext, problems: Problem[]): TemplateResult {
  const { i18n } = ctx;
  if (problems.length === 0) {
    return html`<p class="message">
      <ha-icon class="fine" icon="mdi:check-circle-outline" aria-hidden="true"></ha-icon>
      <span>${i18n.t('no_problems')}</span>
    </p>`;
  }
  return html`<div class="summary">
    <div class="problems" role="group" aria-label=${i18n.t('problems')}>
      ${problems.map(
        ({ kind, items }) => html`<button
          type="button"
          class="problem"
          data-focus="s:${kind}"
          aria-expanded=${kind === ctx.open ? 'true' : 'false'}
          @click=${() => ctx.toggle(kind)}
        >
          ${i18n.plural(`problem_${kind}`, items.length)}
        </button>${kind === ctx.open ? affected(ctx, items) : nothing}`,
      )}
    </div>
  </div>`;
}

export const summaryStyles = css`
  .fine {
    color: var(--success-color, #43a047);
  }
  .summary {
    margin: 0 8px 8px;
  }
  .problems {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 8px;
  }
  .problem {
    min-height: 44px;
    padding: 4px 12px;
    border-radius: 12px;
    font-size: 13px;
    line-height: 18px;
    text-align: left;
    background: color-mix(in srgb, var(--warning-color, #ffa600) 16%, transparent);
  }
  .problem[aria-expanded='true'] {
    box-shadow: inset 0 0 0 2px var(--warning-color, #ffa600);
  }
  /* A line of its own, directly below its entry. */
  .affected {
    flex: 1 0 100%;
  }
  .affected button {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    min-height: 44px;
    padding: 4px 8px;
    text-align: left;
    --mdc-icon-size: 18px;
  }
  .affected .label {
    flex: 1;
  }
`;
