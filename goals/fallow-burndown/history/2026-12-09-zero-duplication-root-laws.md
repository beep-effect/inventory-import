---
type: History
title: Zero duplication, the root laws made to pass
description: Step 5's pull request brought to zero clone groups after main's newer code, its root laws cleared, and the similar-code candidates it opened consolidated or given verdicts.
---

# Zero duplication, the root laws made to pass

Branch `fallow-burndown/zero-duplication-rebased`, pull request #1422, merged with main three times on 2026-12-09.

## What this round did

- **Clone groups to zero.** Every group `bun run beep laws clones` found after the merges was consolidated into one
  shared implementation: the census schemas, rules and tasks; the two `turbo.json` files the laws read
  (`Turbo.task.ts`); the typed laws' profile check, file listing, finding cases and sentences (`typedRule.ts`); the
  event-prop fields; `gitPaths`; the apikey columns (`apikeyFields`, filled with each database's column kinds); the
  better-auth send-code call; the form's box ref; and ten groups in the ontology experiment.
- **One reasoned ignore.** `dup:f2ed8fe1:2`: the 28 members of `ImportStore`, named one by one in the memory layer and
  in catalog-domain's `test/instrumentedImports.ts`. `laws service-shape` requires each layer to give every member as a
  shorthand const, never a spread of another store, so each whole layer lists them all.
- **Field sets as functions.** The field sets the branch shares (`unlistedCase`, `silencedCase`, `placeAtCase`,
  `ledgerSaidCase`, `documentFindingFields`, `workflowDriftCases`, `fileItem`, `takenBackBy`, `createdFields`, the
  stored-outcome columns) are functions that return them, as main shares `unreadFindingCase`, so the identity law reads
  no unnamed schema export.
- **Ledgers lowered.** `tryCode.ts` came off the comment-paths and provenance ledgers, as it breaks neither rule now.
- **Plan row 5** is main's wording again with only its status cell changed; its scope sentence moved to
  [the zero-duplication history](2026-12-08-zero-duplication.md).
- **Similar code.** The candidates CI listed for the pull request were consolidated where the pair was a copy in a file
  the pull request already touched (the census's `endedAs`, the inventory test support's JSON reading), and every other
  pair has a verdict with its reason in `.fallow/similar-code-verdicts.json`.
