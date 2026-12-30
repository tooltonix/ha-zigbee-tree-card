import { readdirSync } from 'node:fs';
import { expect, it } from 'vitest';

it('SRC-2: Home Assistant accepts the file name of the map package as the name of a package', () => {
  const files = readdirSync('examples');
  expect(files).toContain('network_map.yaml');
  for (const file of files) expect(file).toMatch(/^[a-z0-9]+(_[a-z0-9]+)*\.yaml$/);
});
