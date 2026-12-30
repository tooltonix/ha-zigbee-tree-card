import { type Key, localizer } from './i18n';

/** Schema for the built-in form of the visual editor. */
export function configForm(language: string) {
  const i18n = localizer(language);
  const entity = (name: string, domain: string) => ({
    name,
    selector: { entity: { domain } },
  });
  const number = (name: string, max: number) => ({
    name,
    selector: { number: { min: 1, max, mode: 'box' } },
  });
  return {
    schema: [
      { name: 'title', selector: { text: {} } },
      entity('entity', 'sensor'),
      { name: 'show_scan', default: true, selector: { boolean: {} } },
      entity('scan_button', 'input_button'),
      { name: 'base_topic', selector: { text: {} } },
      number('stale_after', 8760),
      number('battery_low', 100),
      {
        // Not `expandable`: an open one refers to an element that does not exist (aria-controls).
        type: 'grid',
        name: 'thresholds',
        schema: [number('good', 255), number('weak', 255)],
      },
      {
        name: 'language',
        selector: {
          select: {
            mode: 'dropdown',
            options: [
              { value: 'en', label: 'English' },
              { value: 'de', label: 'Deutsch' },
            ],
          },
        },
      },
    ],
    computeLabel: (schema: { name: string }) => i18n.t(`editor_${schema.name}` as Key),
  };
}
