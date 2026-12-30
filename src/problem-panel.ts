import { css, html, nothing, type TemplateResult } from 'lit';
import type { Localizer } from './i18n';
import type { Cause, Diagnosis, Finding } from './model/diagnosis';
import type { ProblemKind } from './model/insights';
import { type PanelContext, renderPanel } from './panel';

export interface ProblemContext extends PanelContext {
  problems: Diagnosis[];
  open: ProblemKind | null;
  /** Search or filters are set. A choice here replaces them. */
  filtersOn: boolean;
  toggle(kind: ProblemKind): void;
  /** Leads to the row of a device. */
  showDevice(id: string): void;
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

function affected(ctx: ProblemContext, findings: Finding[]): TemplateResult {
  return html`<ul role="list" class="affected">
    ${findings.map(
      ({ device: { node }, causes }) => html`<li>
        <button type="button" data-focus="p:${node.id}" @click=${() => ctx.showDevice(node.id)}>
          <span class="label">${node.name}</span>
          <ha-icon icon="mdi:chevron-right" aria-hidden="true"></ha-icon>
        </button>
        ${causes.map((cause) => html`<p>${explain(ctx.i18n, cause)}</p>`)}
      </li>`,
    )}
  </ul>`;
}

export function renderProblems(ctx: ProblemContext): TemplateResult {
  const { i18n, problems } = ctx;
  const { t } = i18n;
  return renderPanel(
    ctx,
    'problems',
    t('problems'),
    ctx.filtersOn ? t('replaces_filters') : null,
    // The last problem can be solved while the panel is open.
    problems.length === 0
      ? html`<p>${t('no_problems')}</p>`
      : html`${problems.map(({ kind, findings }) => {
          const open = kind === ctx.open;
          return html`<button
              type="button"
              class="problem"
              data-focus="s:${kind}"
              aria-expanded=${open ? 'true' : 'false'}
              @click=${() => ctx.toggle(kind)}
            >
              <span>${i18n.plural(`problem_${kind}`, findings.length)}</span>
              <ha-icon
                .icon=${open ? 'mdi:chevron-up' : 'mdi:chevron-down'}
                aria-hidden="true"
              ></ha-icon>
            </button>
            ${open ? affected(ctx, findings) : nothing}`;
        })}`,
  );
}

export const problemStyles = css`
  .problem {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    min-height: 44px;
    margin-bottom: 8px;
    padding: 8px 12px;
    border-radius: 12px;
    font-size: 14px;
    line-height: 1.43;
    text-align: left;
    background: color-mix(in srgb, var(--warning-color, #ffa600) 16%, transparent);
  }
  .problem span {
    flex: 1;
  }
  .problem[aria-expanded='true'] {
    box-shadow: inset 0 0 0 2px var(--ztc-warning);
  }
  .affected {
    margin-bottom: 8px;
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
    line-height: 1.385;
    color: var(--secondary-text-color, #5f6368);
  }
  .affected .label {
    flex: 1;
  }
  .problem:focus-visible {
    outline-offset: 2px;
  }
  @media (forced-colors: active) {
    .problem {
      border: 1px solid ButtonBorder;
    }
    .problem[aria-expanded='true'] {
      border-width: 3px;
    }
  }
`;
