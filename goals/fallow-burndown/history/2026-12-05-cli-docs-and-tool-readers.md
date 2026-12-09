---
type: History
title: CLI docs and tool readers
description: The functions over the complexity limits split on the fallow-burndown/complexity branch, how each split was shown to keep its behaviour, and what stays.
---

# CLI docs and tool readers

The branch `fallow-burndown/complexity` starts at main `69818ec91` and takes main again at `bda63a045`. Fallow 3.53
counted 362 findings on `fallow health --complexity` at the start and 327 at `a06d54c85`. Every function the table
names was above 7 cyclomatic or 10 cognitive and now has no finding.

| File | Functions split (cyclomatic/cognitive before) |
| --- | --- |
| `cli/.../Docs/Markdown.rules.ts` | `proseBlocks` (36/55), `destinationAt`, `scan` |
| `catalog/web/.../RetryQueuedReviewAct.rules.ts` | `retryQueuedReviewAct` |
| `agent-record/src/Erase.command.ts` | `runErase` (32/38) |
| `cli/.../Check/CheckRunner.task.ts` | `checkRunIn` (27/29), `memoryGate` |
| `cli/.../Docs/Origins.task.ts` | `docsMigrateOrigins` (25/29), `migrateOrigin` (19/20) |
| `cli/.../Docs/Glossary.task.ts` | `docsGlossary` (21/29), `migrateGlossary` (17/23) |
| `cli/.../Laws/internal/defaultsCode.ts` | `kindOf` (38/31), `optionalIsWrapped`, `literalFallback`, `testGuard`, `rebinds`, `ownProp` |
| `cli/.../Docs/DocModel.task.ts` | `docsModel` (21/21) |
| `cli/.../Docs/DocSource.rules.ts` | the declaration reader (22/25), `rootsOf` (15/18), `membersOfType` (14/13), the facets callback (17/16), the statement loop (11/13), `memberName` |
| `cli/.../Docs/DocLoopPublication.task.ts` | `savedWorktree`, `publishSaved`, `reviewBranch`, `confirmedCommit`, `continuePublication` |
| `cli/.../Docs/DocBlock.rules.ts` | `exampleAt` (22/25) |
| `cli/.../Docs/DocFacets.rules.ts` | `facetsOf` (16/23), `dualCall`'s reader (17/14), `annotationsIn` (12/19) |
| `cli/.../Docs/DocFix.rules.ts` | `siteOf` (19/12), `withCategory` (17/21), `withLead`, the refused-tag edit, `fixTags` |
| `cli/.../Docs/Corpus.rules.ts` | `keySaid` (9/20) |

## How behaviour was kept

Each split was checked by the output of a command that runs it, before and after, on the same tree:

- `defaultsCode.ts`: `bun run beep laws defaults` printed the same findings, and `--write` changed no baseline.
- `DocBlock.rules.ts`: `bun run beep laws doc-layout` gave the same findings on all 47 packages.
- `DocFacets.rules.ts`: `bun run beep laws doc-categories` gave the same findings on all packages.
- `DocSource.rules.ts`: `bun run beep docs stale` printed the same for `@beep/csv`, `@beep/xlsx`, `@beep/utils`
  and `@beep/schema`.

On tbk-worker, `bun run beep check types` at `ae7b8767a` failed only the eight tasks that fail the same way on main
`69818ec91`. A first run at `4c5b1772e` found 12 type errors from these splits, which `ae7b8767a` fixed. These test
files passed there, run one at a time: DocBlock, DocLaws, DocExtract, DocMaintenance, Corpus, Origins, Defaults,
DocLoopReview, DocLoopFix (cli) and Erase (agent-record). At `4c5b1772e` the 27 test files reaching the changed
modules passed, including CheckRunner, HostBudget, MemoryFloor, Glossary, Decisions and the catalog web DraftModel
test. The check of `a06d54c85` (DocFix, Corpus and DocSource) was still running when this was written.

## What stays

- `decide` in `DecideRow.command.ts` (28/58) is held: `Deciding.prove.test` asserts exactly 410 prover paths, and its
  branches are tuned for the prover. It needs the proof loop on tbk-worker.
- The UI screens (`ResultStep`, `ItemsPage`, `ReviewBody`, `ImportPage`) need a check on screen and are not touched.
- The other Docs readers (`FieldLinks.rules.ts`, `DocumentTypes.check.ts` `valueSaid`, `DocStale.task.ts`
  `historicalBaseline`, `Retype.task.ts`, `Origins.rules.ts`, `AgainstMain.task.ts`) and the Laws readers, which a
  separate lane on `fallow-burndown/complexity-laws` reduces.
