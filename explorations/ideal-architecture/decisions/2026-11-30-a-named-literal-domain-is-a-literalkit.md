---
type: Decision
title: "A named literal domain is a LiteralKit"
date: 2026-11-30
state: answered
---

`docs/building.md` says "Literal unions are `Schema.Literals([...])`". SF-6 and the ruling of 2026-11-18
([DECISIONS.md](../DECISIONS.md)) say `LiteralKit`. A trial count found 97 `S.Literals(` and 319 `LiteralKit(`. The
census found 43 bare flags (view, step, page, mode) in 13 packages. Asked by dialog on 2026-11-30, for
[schema-and-unions](../../../goals/schema-and-unions/SPEC.md). He chose the option the agent recommended.

- Question: what is the rule for a literal flag that carries no data?
- Answer: "Named domain is a LiteralKit (Recommended)". A literal domain that has a name, or that any code branches
  on, is a `LiteralKit`, read with its `.match` or `.matchOrElse`. An inline `S.Literals` in one field that nothing
  branches on may stay. `docs/building.md` is corrected.
- Rejected: every `S.Literals` becomes a `LiteralKit`. Leaving the bare flags out.
- Where: the goal's step 2.
- Reverse: restore the sentence in `docs/building.md`.
