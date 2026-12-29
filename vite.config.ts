import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    lib: {
      entry: 'src/zigbee-tree-card.ts',
      formats: ['es'],
      fileName: () => 'zigbee-tree-card.js',
    },
    rolldownOptions: {
      output: { codeSplitting: false },
    },
  },
});
