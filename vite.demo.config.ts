import { defineConfig } from 'vite';

/** The static demo for GitHub Pages. Relative URLs, so that it works from a sub-path. */
export default defineConfig({
  root: 'demo',
  base: './',
  build: {
    outDir: '../dist-demo',
    emptyOutDir: true,
  },
});
