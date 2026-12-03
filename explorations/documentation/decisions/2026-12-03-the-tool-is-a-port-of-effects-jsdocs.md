---
type: Decision
title: "the documentation tool is our own port of Effect's jsdocs checker, and everything reads its JSON model"
date: 2026-12-03
state: answered
---

Raised by research [01](../research/01-effect-docgen.md), [02](../research/02-effect-jsdoc-conventions.md) and
[06](../research/06-effect-ui-and-the-reference-site.md): Effect no longer runs docgen on itself; its private checker
`@effect/jsdocs` (3,598 lines, not on npm) holds the layout, resolves every `@see {@link}` and writes a JSON model,
while docgen keeps one description per export and prints only Jekyll Markdown. He was asked by dialog, with the
recommended option first, and chose it.

- Question: what is the documentation tool built from?
- Answer: "Port @effect/jsdocs (Recommended)". A `bun run beep docs` extractor and checker modelled on Effect's
  jsdocs: a JSON model per export with its sections, titled examples and resolved links. The laws, the stale queue,
  the Markdown, the HTML site, JSON-LD and `llms.txt` all read that one model.
- Rationale: only a model can feed a site, a loop and a staleness queue. Rejected: "Extend @effect/docgen 4.2.0"
  (one description per export, no per-overload docs, no model, a tool Effect stopped using on itself); "Vendor
  beep-effect's fork" (8 more beep packages and a 10,048-line CLI wrapper, with the same limit).
- Reverse: install `@effect/docgen` and print Markdown from it; the standard's layout does not depend on the tool.
