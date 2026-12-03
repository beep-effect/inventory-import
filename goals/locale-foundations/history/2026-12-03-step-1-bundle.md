---
type: History
title: "Step 1: what messageformat adds to the browser's bundle"
description: The entry chunk of the browser's build before and after @beep/locale's Words path and messageformat are imported, minified, gzip and brotli, with each owner's size and the method.
from: goals/locale-foundations
---

# Measurements, step 1

Step 1's status cell in [PLAN.md](../PLAN.md) links here. The plan law lets a branch that changes code touch a plan only
in its status cells and new rows, so the numbers are kept here, not under the plan's table.

## Method

`bun run --cwd apps/inventory build:report` on the branch, then again with a throwaway import added to the end of
`apps/inventory/src/web/web.main.tsx` (never committed): `wordsFor`, `Formatters.make` and `Reader.make` from
`@beep/locale`, and one en-XA `say` of `{$n :integer} rows`, so the Words path and the pseudo-locale are kept. The file
was restored with `git checkout`, and a third build gave the first chunk back byte for byte (same hash,
`index-gWOhbnJq.js`). Minified and gzip sizes are Vite's lines; brotli of the minified chunk is `brotli -q 11` on both
builds' `dist/client/assets/index-*.js`; the report's own figures are of the rendered, unminified modules.

## The entry chunk

| What | Before | After | Change |
| --- | --- | --- | --- |
| `index-*.js`, minified | 1,415.6 kB | 1,444.8 kB | +29.2 kB |
| The same, brotli of the minified file | 370.8 kB | 378.9 kB | +8.1 kB |
| The same, gzip (Vite's line) | 445.7 kB | 455.7 kB | +9.9 kB |
| The same, the report's rendered size | 2,844.8 kB | 2,898.6 kB | +53.8 kB |
| The same, the report's brotli of the rendered modules | 727.6 kB | 745.5 kB | +17.9 kB |
| `messageformat` as an owner, rendered | none | 45.1 kB | |
| `@beep/locale`'s own modules, rendered | none | 6.5 kB | |
| `effect` as an owner, rendered | 909.5 kB | 911.6 kB | +2.1 kB |

No other chunk changed. `@noble/hashes` is not an owner: `Entry.schema.ts`, the one module that imports it, is not in
the build, since `Words` reads `Entry` only as a type. Measured, it is 29.2 kB minified and 8.1 kB brotli, all of it
in the entry chunk while `web.main.tsx` imports it.

## Verdict

The brief's rabbit hole asks step 1 to measure the cost and, if it is large, to precompile the catalogs or make
Paraglide the runtime. It is not large: 8.1 kB brotli is 2.2% of the entry chunk's 370.8 kB. Nothing is precompiled and the runtime stays
`messageformat`. The figure is read again when the Review step first imports the Words path (step 7), since then it is
paid on every load rather than in a throwaway import.

The review's fixes after this measurement (parameters written by the reader's formatters, a translation that does not
compile passed over) add a few lines to `Words` and no new dependency; the measurement was not run again.
