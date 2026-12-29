# 3. TypeScript, Lit and Vite

**Status:** proposed, 2026-12-28

**Context.** The original card is plain JavaScript that replaces its whole HTML on each update. This loses keyboard focus and requires manual escaping.

**Decision.** TypeScript in strict mode, Lit for rendering, Vite for the bundle, Biome for lint and format.

**Consequences.** Lit updates only what changed and escapes text by default, and Home Assistant's own frontend uses it too. In return, a build step is needed. Lit is bundled, never loaded from a CDN, so the card works offline.
