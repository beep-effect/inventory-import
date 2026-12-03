---
type: Decision
title: "\"exact exports\" holds where no later decision gives pattern keys"
date: 2026-12-03
state: answered
---

Raised by [goals/public-surface](../../../goals/public-surface/PLAN.md), step 5. It marks a frozen entry that later
decisions changed; it records which governs and makes no new choice.

The frozen log's "file naming" (2026-11-18) says every package has exact exports and "`internal/` never exported".
Since then Benjamin gave pattern keys to three families: a domain and a contract (module-taxonomy decision 25b), a
UI package (2026-11-29, a UI package exports one pattern key per kind) and the kit's house files (2026-11-29, the
kit's house files get pattern keys, the vendored files stay).

- Question: which governs where the two meet?
- Answer: the later decisions, each for its families. "Exact exports" holds for every other family: a host, a
  driver, the kernel, a foundation package that is no UI package, infra, ontology, the CLI and `apps/model`.
  "`internal/` never exported" holds everywhere.
- Rationale: each later decision names its families and was made knowing the earlier one. The frozen log is not
  edited.
- Lands with: [the public-surface standard](../../../docs/standards/internals.md), PS-2 and PS-4.
- Reverse: a new decision for a family.
