---
type: Decision
title: "The port reaches a branch by copying the experiment's folder whole; the schema package's additions stay Benjamin's"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "I copy the experiment only"
  - "I copy the port and the schema additions"
  - "You commit it, I branch from it"
recommended: "I copy the experiment only"
answer: "I copy the experiment only"
---

Question: how does the uncommitted OSDK port get onto a branch? On 2026-12-04 it is in Benjamin's primary clone
only, on `main`: 97 files staged under `scratchpad/experiments/data-table`, with uncommitted additions to the
`@beep/schema` package that the port imports (a `MappedLiteralKit` folder, `Sha256.ts`, a change to its
`package.json`). The agent works in a worktree and does not edit his clone.

Answer: the agent copies the experiment's folder only. It is committed whole as the first commit of the first
slice, so that the full port is in history, and pruned in the commits after. The additions to `@beep/schema` stay
his and out of the branch. "I chose; the agent recommended the same."

Rationale: nothing unfinished of his is committed in a foundation package under another name. The pruned core does
not need them: with Foundry's wire names no longer a constraint
([the table's core only](2026-12-04-the-tables-core-only.md)), a literal that was mapped from a wire name is a
plain literal, and `Sha256` was used by `Shape`, which goes. The whole port's first commit does not type-check for
that reason, which no check reads: an experiment is outside `bun run check`. When the slice's pull request merges,
he discards his local copy of the folder, which would otherwise conflict on his next pull. Rejected: copying the
schema package's additions too; waiting for him to commit both to a branch of his own.

Correction, the same day: the question's premise was stale when it was asked. Benjamin had committed the port and
the schema package's additions on a local branch of his own, `@experiment/data-table` (two commits titled
"preparing to merge in main", not pushed). The answer stands as given: the slice's first commit holds the same 97
files, copied. If his branch reaches `main` before the slice does, the slice is rebased onto it, so that the
pruning is a deletion in history and no merge brings a pruned file back.

Reverse: the slice is rebased onto his branch, and its first commit, then empty, is dropped.
