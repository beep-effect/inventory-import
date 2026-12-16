---
type: Decision
title: "Narrow code-only law partitions on documents-only pull requests now via hosted CI"
date: 2026-12-10
state: answered
chose: orchestrator
asked: delegated
options:
  - "Narrow now via hosted CI"
  - "Hold until local check replay resumes"
recommended: "Narrow now via hosted CI"
answer: "Narrow now via hosted CI"
decides: goals/check-selection#2
---

Question: On `#1646` (a `goals/`-only pull request), `The plan of this run` took ~9 minutes instead of under 3 minutes
because `laws-ledgers` (`ledger-laws:check`, uncached, 3m21s) and `laws-documentation` (145 package doc tasks, 2m46s)
still had `PartitionReach.Every` and ran on `DocumentsOnly` pull requests. How should we proceed while the
no-local-checks rule is active?

Answer: The orchestrator chose "Narrow now via hosted CI" (delegated, 2026-12-10), as recommended, with one condition:

- **`merge_group` runs every law partition in full.** Narrowing `laws-ledgers`, `laws-scratch`, `laws-heavy`, and
  `laws-documentation` from `PartitionReach.Every` to `PartitionReach.Profiled("rest")` leaves them out only on
  documents-only `pull_request` runs (while `laws-root` — holding `docs:check`, `format:check`, `keys:check`,
  `private-paths:check`, `decision-pointers:check`, etc. — stays `PartitionReach.Every`). On `merge_group`, `push`,
  `schedule`, and `workflow_dispatch`, `planFor` still allocates every law partition in full, so nothing reaches `main`
  unchecked.
- **Follow-up when local checks resume:** run `bun run beep check replay` over merged pull requests to confirm 0 missed
  red jobs for this narrowing rule alongside the `package.json` replay.

Reverse: change `reach` on `laws-ledgers`, `laws-scratch`, `laws-heavy`, and `laws-documentation` in
`CiPartitions.data.ts` back to `PartitionReach.cases.Every.make({})`.
