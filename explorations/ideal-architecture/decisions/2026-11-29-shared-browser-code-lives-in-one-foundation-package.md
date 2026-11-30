---
type: Decision
title: "shared browser code lives in one foundation package, which the client and the kit both import"
date: 2026-11-29
state: answered
---

Raised by Benjamin's question of 2026-11-29 on the consistency of the UI packages. `laws boundaries` lets a
`ui-system` package import only `ui-system` and the foundation, and the client only the kernel and the foundation, so
the kit and the client cannot import each other. Read from the files that day: `packages/review`,
`packages/catalog/web` and the kit each have an `internal/browser.ts`; the helpers `query`, `data` and `refCallback`
are in two of them and `closest` in two; the client's `PageRuntime.browser.ts` and the kit's `PageRuntime.ts` export
the same two names (`installPageRuntime`, `pageRuntime`), and the app's `web.main.tsx` installs both. Asked by
dialog, the recommended option first. He chose the recommended option.

- Question: where does shared browser code live?
- Answer: "One foundation package for it (Recommended)": a small new package in `packages/foundation`, made with
  `bun run beep create-package`, holds the DOM helpers, the storage helpers and the one page runtime as `.browser.ts`
  and `.runtime.ts` files. The client, the kit, the review region and the slices import it, since every family may
  import the foundation. The copies go, and the app installs one page runtime.
- Rationale: one copy, with no change to who may import whom. Rejected: "In the kit; the client keeps its own" (the
  two page runtimes and the storage code stay doubled); "Let the kit import the client" (the kit, under the
  foundation, would depend on the package that talks to the API); "Keep the copies".
- The package's name and its exact files are the goal's to propose; `@inventory/browser` was the sketch.
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/SPEC.md).
- Reverse: move each file back into the package that used it and remove the package.
