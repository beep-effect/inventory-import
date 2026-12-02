---
type: Decision
title: "The client keeps finite versions and event positions"
date: 2026-12-01
state: answered
---

**Decision:** Five findings of `@inventory/client` (row 36, answer 16 of `goals/package-quality-loop`) ask the
client's `Commit.version`, `ReadFrame.Entry.seq` (two findings), `PredictAt.version` and `ConsistencyTimeout.version`
to change `S.Finite` to `S.Number`, as Alchemy's schemas have them. Answer 16's decision
([decisions/2026-12-01-the-client-people-sign-in-and-upload-plumbing-apply-all-twenty-six-fixes.md](../../../decisions/2026-12-01-the-client-people-sign-in-and-upload-plumbing-apply-all-twenty-six-fixes.md))
says the client mirrors Alchemy's number shapes. Does the client take `S.Number` here?

**Answer:** No. Benjamin delegated this decision to the orchestrator (night of 2026-12-01). The orchestrator chose to
keep `S.Finite` for the five, and the agent recommended the same. The other eight findings of answer 16 are built as
written.

**Why:** The repository's type-check makes Effect's `schemaNumber` diagnostic an error (`tsconfig.base.json`, line
232: "This Schema number API accepts `NaN`, `Infinity`, and `-Infinity`"). No source in the repository uses
`S.Number`, and a law refuses the `@effect-diagnostics` comment that would switch the diagnostic off for one line. The
other way to mirror Alchemy, importing its own field schemas, would make `@alchemy.run/domain` a runtime dependency of
the client. That puts a model in a package built to hold none, which is against its shape. And Alchemy only writes
whole numbers here: a stream's sequence starts at 1, and a caught-up cursor is 0 when there is nothing. A non-finite
version never reaches the client from the server, so nothing changes for anyone's data.
