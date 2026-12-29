import { css, html, nothing, type TemplateResult } from 'lit';
import type { Localizer } from './i18n';
import type { Cause, Diagnosis, Finding } from './model/diagnosis';
import type { ProblemKind } from './model/insights';

export interface SummaryContext {
  i18n: Localizer;
  open: ProblemKind | null;
  toggle(kind: ProblemKind): void;
  /** Leads to the row of a device. */
  show(id: string): void;
}

export function explain(i18n: Localizer, cause: Cause): string {
  if ('names' in cause) {
    const names = i18n.list(cause.names);
    return cause.rule === 'behind' || cause.rule === 'maybe'
      ? i18n.plural(`cause_${cause.rule}`, cause.names.length, { names })
      : i18n.t(`cause_${cause.rule}`, { names });
  }
  if ('percent' in cause) {
    return i18n.t(`cause_${cause.rule}`, { percent: i18n.percent(cause.percent) });
  }
  if ('lqi' in cause) return i18n.t('cause_link', { lqi: i18n.number(cause.lqi) });
  return i18n.t(`cause_${cause.rule}`);
}

function affected(ctx: SummaryContext, findings: Finding[]): TemplateResult {
  return html`<ul class="affected">
    ${findings.map(
      ({ device: { node }, causes }) => html`<li>
        <button type="button" data-focus="p:${node.id}" @click=${() => ctx.show(node.id)}>
          <span class="label">${node.name}</span>
          <ha-icon icon="mdi:chevron-right" aria-hidden="true"></ha-icon>
        </button>
        ${causes.map((cause) => html`<p>${explain(ctx.i18n, cause)}</p>`)}
      </li>`,
    )}
  </ul>`;
}

export function renderSummary(ctx: SummaryContext, problems: Diagnosis[]): TemplateResult {
  const { i18n } = ctx;
  if (problems.length === 0) {
    return html`<p class="message">
      <ha-icon class="fine" icon="mdi:check-circle-outline" aria-hidden="true"></ha-icon>
      <span>${i18n.t('no_problems')}</span>
    </p>`;
  }
  return html`<div class="summary">
    <div class="chips problems" role="group" aria-label=${i18n.t('problems')}>
      ${problems.map(
        ({ kind, findings }) => html`<button
          type="button"
          class="chip problem"
          data-focus="s:${kind}"
          aria-expanded=${kind === ctx.open ? 'true' : 'false'}
          @click=${() => ctx.toggle(kind)}
        >
          <span>${i18n.plural(`problem_${kind}`, findings.length)}</span>
        </button>${kind === ctx.open ? affected(ctx, findings) : nothing}`,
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
  .chips {
    display: flex;
    flex-wrap: wrap;
    column-gap: 6px;
  }
  /* The chip looks small, but the button around it is easier to hit. */
  .chip {
    min-width: 36px;
    min-height: 36px;
    font-size: 13px;
    line-height: 18px;
  }
  .chip span {
    display: block;
    padding: 4px 10px;
    border-radius: 13px;
  }
  .problem span {
    background: color-mix(in srgb, var(--warning-color, #ffa600) 16%, transparent);
  }
  .problem[aria-expanded='true'] span {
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
  .affected p {
    margin: 0 8px 8px;
    font-size: 13px;
    line-height: 18px;
    color: var(--secondary-text-color, #5f6368);
  }
  .affected .label {
    flex: 1;
  }
`;
