---
type: Decision
title: "a check carries a plain record and no name; named is for a block and a schema's wire side"
date: 2026-12-03
state: answered
---

Raised by the proof round: the run-time review and the value-schema rewrite in
`scratchpad/experiments/identity/`. Effect documents a filter's `identifier` as the identifier "for the schema after
this filter is attached", and `resolveIdentifier` reads the last check's record. So a check named with `$I.named`
names every schema that ends with it: two different schemas over one check both resolved to
`@inventory/probe/ShelfCodeForm`, and JSON Schema and OpenAPI emitted `ShelfCodeForm` and `ShelfCodeForm_1`. And
`$I.annotate` after a check writes into that same record, so the check's name is overwritten: kernel's `Instant`
loses `InstantYear` that way today. The repository has 17 top-level checks, 6 of them exported, and 4 named inside
their schema's own chain. He was asked by dialog, with the recommended option first, and chose it.

- Question: what does a check (`S.makeFilter`, `S.isPattern` and the other `S.is*`) carry?
- Answer: "A plain record, no name (Recommended)". A check is written `S.makeFilter(f, { description })`, with
  `expected` and the other keys Effect gives a filter, and the schema that uses it is named with `$I.annotate`.
  `$I.named` is for a `@alchemy.run/domain` block and for a schema's wire side (`S.annotateEncoded`), and the law
  refuses it on a check, as it refuses a hand-written `identifier` there.
- Rationale: a check's name was never the check's: it was its carrier's, and the carrier is named by `$I.annotate`
  already. A failed decode prints the check's `expected` text with or without the identifier, so nothing a person
  reads changes. This amends [three verbs](2026-12-03-three-verbs-on-the-composer.md), which gave checks to `named`;
  the three verbs and their call shapes stand. Rejected: keeping `$I.named` on a check with a law that requires its
  carrier to be annotated (the name is still read by nothing); leaving it as decided (a check used by two schemas
  gives numbered copies in generated documents).
- Reverse: allow `$I.named` on a check again and add the law rule that a schema whose last check is named is
  annotated itself.
