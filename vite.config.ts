import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

/** Lit is part of the file, and its licence has to go with every copy. */
const licence = `/*! Contains Lit.\n${readFileSync('node_modules/lit/LICENSE', 'utf8')}*/`;

export default defineConfig({
  build: {
    lib: {
      entry: 'src/zigbee-tree-card.ts',
      formats: ['es'],
      fileName: () => 'zigbee-tree-card.js',
    },
    rolldownOptions: {
      output: { codeSplitting: false, postBanner: licence },
    },
  },
});
