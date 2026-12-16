---
type: Decision
title: "The browser runtime's clients load after the first paint"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
options:
  - "With the runtime, after first paint"
  - "Only once someone is signed in"
  - "Model clients only, keep the API contract"
recommended: "With the runtime, after first paint"
answer: "With the runtime, after first paint"
supersedes:
  - explorations/ideal-architecture/decisions/2026-12-16-the-first-load-splits-every-library-from-the-app
governs:
  - apps/inventory/vite.config.ts#firstLoad
  - apps/inventory/src/web/Runtime/Api.runtime.ts#appRuntime
---

# The browser runtime's clients load after the first paint

I chose; the agent recommended the same (dialog, 2026-12-16).

## Question

With every library split from the app's own first-load chunk
([the split](2026-12-16-the-first-load-splits-every-library-from-the-app.md)), that chunk was still 922 kB. Most of it
was the catalog: its domain (439 kB before minification), its contract (242 kB) and its screens' refusal words, on the
sign-in screen, because the browser's one runtime held the client for the whole API and the catalog's model client
from the page's first line. Taking the catalog off the first load means the runtime gets those clients later. When is
their code fetched?

## Answer

With the runtime, after first paint. The runtime's clients (the client for the whole API, the usage and the catalog
model clients) are a module of their own, `apps/inventory/src/web/Runtime/Clients.layer.ts`, which `appRuntime` asks
for with `import()` as it is built. The page's first work runs on the runtime at start, so the code is fetched in the
background for everyone while the first screen is drawn, and whatever runs on the runtime waits for it. The catalog
screens are bound to the runtime by a module the workspace imports (`Runtime/Catalog.runtime.ts`), and the review's
refusal words are installed there.

The first load keeps the five chunks of the split it supersedes. The warning limit is 450 kB, just above the largest
chunk of the browser's build, which is now the clients' own (407 kB); the largest on the first load is Effect's.

The workspace is drawn once its code and the runtime's clients are both here (`ready` in `Runtime/Api.runtime.ts`):
a screen that runs something on the runtime at once, as saving an upload's progress does, finds it built.

Measured on `main` at 4dae8cdf83, minified and brotli:

| | Before | After |
| --- | --- | --- |
| app (`index`) | 922 kB, 219 kB | 332 kB, 84 kB |
| `vendor` | 248 kB, 68 kB | 126 kB, 34 kB |
| `effect` | 436 kB, 122 kB | 390 kB, 110 kB |
| `react`, `ui-sdk` | 218 kB and 305 kB | the same files |
| First load, all script files | 2,129 kB, 557 kB | 1,373 kB, 375 kB |
| The clients, fetched after it | on the first load | 704 kB, 185 kB |

## Options

- **With the runtime, after first paint.** The one runtime stays one. Five files of the app change and no package
  does. A person who is not signed in still downloads the clients, after the sign-in screen is drawn; they are there
  when the person signs in.
- **Only once someone is signed in.** A person who is not signed in never downloads the 185 kB. The runtime and the
  atoms' registry would have to gain the catalog's services after they are made, which changes `@inventory/client`'s
  atom runtime and the rule that there is one runtime.
- **Model clients only, keep the API contract.** Only the catalog's model client and its refusal words move; the
  client for the whole API stays on the first load. About half the saving.

## Reversing it

A new answered decision that supersedes this one.
