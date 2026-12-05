---
type: Decision
title: "A law's ledger is one file per package, in the package it counts"
date: 2026-11-29
state: answered
reversal: "Have the writer join the shards back into packages/tooling/tool/cli/ledgers/<law>.json."
governs:
  - packages/tooling/tool/cli/src/commands/Laws/internal/ledger.ts
---

Question: how the ledgers are stored. Twelve files in `packages/tooling/tool/cli/ledgers`, one per law for the whole
repository, conflicted 34 times; pull request 160 adds a thirteenth.

Answer: each law's counts move to the package they count (`packages/catalog/domain/ledgers/fn-return.json`), sorted,
one file a line. Counts are unchanged, only moved. "I chose; the agent recommended the same."

Rationale: two lanes in different packages never share a ledger file, and a sweep that empties a ledger deletes small
files instead of rewriting one. It is beep-effect's shard fix. Rejected: no committed ledger, computed against the
merge base (every run counts twice, a count is not readable in the repository, a local run needs the base), and
leaving them (each new law starts a new repository-wide ledger at its largest).

Where the counts of files outside any package are kept was left open here, and is answered in [the root's ledger part](2026-11-29-root-ledger-part.md).
