import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const file = new URL('../dist/zigbee-tree-card.js', import.meta.url);
const limit = 60_000;
const code = readFileSync(file);
const size = gzipSync(code).length;

console.log(`dist/zigbee-tree-card.js: ${size} bytes gzip (limit ${limit})`);
if (size > limit) {
  console.error('Bundle size limit exceeded.');
  process.exit(1);
}
// Lit is part of the file, and its licence has to go with every copy.
if (!code.includes('BSD 3-Clause License') || !code.includes('Google LLC')) {
  console.error('The licence of Lit is missing.');
  process.exit(1);
}
