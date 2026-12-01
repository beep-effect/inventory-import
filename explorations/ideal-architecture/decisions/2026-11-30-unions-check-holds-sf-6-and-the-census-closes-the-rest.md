---
type: Decision
title: "unions:check holds SF-6, and the census closes the rest"
date: 2026-11-30
state: answered
---

No law reads SF-6 today. A trial count found 116 lines in 53 files that compare a `kind` by hand, 17 `switch`
statements, and 58 `S.Union` calls with no `toTaggedUnion` near them. No parser can tell a hand check or a hand
mapping from other code. Asked by dialog on 2026-11-30, for
[schema-and-unions](../../../goals/schema-and-unions/SPEC.md). He chose the option the agent recommended.

- Question: how is the goal held once it is done?
- Answer: "unions:check + census list (Recommended)". A new law, `unions:check`, has a ledger that only falls. It
  refuses every `switch`, a discriminator of a known union compared by hand, and an `S.Union` of structs not closed
  by `S.toTaggedUnion`. The transformation side has no law. The census is committed in the goal, and every line is
  closed as moved or kept with its reason.
- Rejected: a second law that refuses named shapes outside a schema (`Number(` on text, `.split(` chains,
  `JSON.parse`, a wall of `isX` helpers), because it needs many exceptions. Review only.
- Where: the goal's steps 3 and 4.
- Reverse: delete the law and its ledgers.
