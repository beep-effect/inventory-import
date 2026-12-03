---
type: Decision
title: "the documentation site is its own app on effect/ui, after a scratchpad trial"
date: 2026-12-03
state: answered
---

Raised by research [06](../research/06-effect-ui-and-the-reference-site.md): Effect UI is Effect's own
Elm-architecture UI framework, `effect/ui`, shipped in effect 4.2.0 on 2026-12-02 and marked unstable; it is
headless, and its styled layer `effectcn` has no licence yet. `docs/ui.md` says "Do not add another UI library"
and the app is React. He was asked by dialog, with the recommended option first, and chose it.

- Question: what is the documentation site built on?
- Answer: "effect/ui, its own app (Recommended)". A separate `apps/docs` on `effect/ui` with its Markdown,
  prerender and routing modules, styled with this repository's theme tokens. `docs/ui.md` gains an exception for
  this one app, and the React-only laws do not read it. A scratchpad trial comes first, to prove it passes
  `bun run check`.
- Rationale: it is what he asked for, and effect 4.2.0 is already pinned, so it adds no dependency. Rejected:
  "React, on @inventory/ui" (one house style, but not effect ui); "Decide after a trial of both" (a second trial).
- Reverse: build the app on `@inventory/ui`; the model, the Markdown, JSON-LD and `llms.txt` do not change.
