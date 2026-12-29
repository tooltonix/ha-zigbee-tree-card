import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const file = new URL('../dist/zigbee-tree-card.js', import.meta.url);
const limit = 60_000;
const size = gzipSync(readFileSync(file)).length;

console.log(`dist/zigbee-tree-card.js: ${size} bytes gzip (limit ${limit})`);
if (size > limit) {
  console.error('Bundle size limit exceeded.');
  process.exit(1);
}
