---
type: Decision
title: "A screen whose code did not load draws the newer-version alert in its place, through lazyScreen"
date: 2026-11-29
state: answered
governs:
  - packages/catalog/web/src/Catalog/LazyScreen.atoms.ts
  - packages/catalog/web/src/Catalog/LazyScreen.component.tsx
reversal: "Let a lazy screen's rejected chunk reach React again, as it did before."
---

Question: where a screen chunk that did not load is caught. Each page and step is a `React.lazy` chunk, and none has an
error boundary, so a chunk a deploy replaced blanks the page, while the reader worker's chunks already read "A newer
version is out. Reload to carry on".

Answer: a `lazyScreen(load)` helper, in a package that may already import both `@inventory/client` and
`@inventory/ui`, that loads through `loadChunk` and draws the newer-version alert with its Reload button in that
screen's place. No new package edge. The filters inside `packages/ui` stay as they are and are listed. "I chose; the
agent recommended the same."

Rationale: the person keeps the frame and the screen's neighbours, and reads the same words and button as the
reader's own missing chunk; the page still never reloads by itself. Rejected: `@inventory/client` depending on
`@inventory/ui` (a new edge between packages, for one helper), and one error boundary around the workspace (a failed
screen would replace the whole workspace, not just itself).
