---
type: Plan
title: "Module kinds, plan"
description: "The steps of the module kinds goal in the order the brief's Map gives, each with what it is built on, what gates it and its status, and the choices made in each step built."
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance. A step is one part of
[the brief's](../../explorations/module-taxonomy/BRIEF.md) Map. Status is one of `todo`, `doing`, `done`, `closed`
(tried, did not hold up, with the reason). The packet was written on 2026-11-27; steps 1 to 3 were built the same
day, steps 5 to 9 after them, and step 4 on 2026-11-29. Every step is done; the closing note is the last section.

| # | Step | Built on | Needs first | Status |
| --- | --- | --- | --- | --- |
| 1 | The registry as a schema and a table | NET-NEW in `packages/tooling/tool/cli/src/commands/Laws/`; the cut in `scratchpad/experiments/kind-registry/Kinds.registry.ts` | nothing | done |
| 2 | `block-files` reads the registry | `BlockFiles.rules.ts` and `test/BlockFiles.test.ts` | step 1 | done |
| 3 | Nine ports renamed to `.port.ts`, with their export entries and imports | the eight `.store.ts` files of the two models and `ModelAllowance.gateway.ts` | step 2 | done |
| 4 | `boundaries` asks the registry the kind of each import | `Boundaries.rules.ts`; `scratchpad/experiments/kind-registry/KindRegistry.test.ts` | steps 1 to 3 merged | done |
| 5 | `.event.ts`, `.state.ts`, `.transition.ts` and `.union.ts` as kinds; decision 2's three checks; decision 8's count | `Kinds.registry.ts`, `BlockFiles.rules.ts` | step 2 | done |
| 6 | The kinds of decisions 6, 7 and 9 to 11 in the registry (`.config.ts`, `.route.ts`, `.sealed.ts`, `.host.ts`, `.cron.ts`, `.singleton.ts`, a surface's four); `.handler.ts` and `.live.ts` retired; a model's merged Live in `<Model>.model.ts` | `Kinds.registry.ts`; the brief's placement table | step 2; before `alchemy-domain-uptake` builds the first of them | done |
| 7 | `Host.ts` to `<Model>.host.ts` in both hosts, `Config.ts` to `Auth.config.ts`, `Adapters.ts` into the host file; `.reference.ts` kept as a kind | `packages/access/host/src`, `packages/catalog/host/src` | step 6 | done |
| 8 | Every block of `Import` in a file of its kind, read as a namespace; the 60 mutants written again | `Import.aggregate.ts`; `scratchpad/experiments/catalog-model/model/Import` | step 5; his word on the order, given 2026-11-27 | done |
| 9 | The same for `Row`, `Group` and the four decisions | `Row.aggregate.ts`, `Group.aggregate.ts`, `Review/*.decision.ts`; `catalog-model/model` | step 8 | done |

## First slice

Steps 1 to 3, one pull request. It changes no code a proof reads, and `bun run check` holds it. Sixteen of the two
contexts' 173 files are refused by the experiment's registry today: the nine ports, the four with no ending and the
three endings used once. Step 3 cleared nine and steps 6 and 7 the rest.

## Choices made in the first slice

- **The registry is `packages/tooling/tool/cli/src/commands/Laws/Kinds.schema.ts`**, 37 kinds by ending: the
  experiment's 28 and the nine blocks `block-files` already placed (view, query, projection, stream, policy, saga,
  external, rewrite, compaction). Each row is a `Kind` with what it declares, who holds it, who imports it, and for an
  ending that names a block: what declares it, whether the file must declare it, and what else the file may hold.
- **`block-files` derives five of its six tables from the registry** (`placed`, `reserved`, `holds`, `besideItsOwn`,
  `homes`, and `declarers` but for two lines). An event and a relation have no ending yet, so what declares them
  stays in the law until step 5 gives an event one.
- **A command's and an external system's row is held by a contract too**, as decision 32 of `alchemy-domain` keeps
  both endings there. The experiment's table had them in the model only.
- **Who imports a kind was data nobody read** until step 4. A policy, a saga, a projection, a rewrite, a compaction
  and an external system are closed to a screen there; a view, a query and a stream are open. The agent's call in
  this slice; he confirmed it on 2026-11-29, before step 4 was built ("Keep the six closed", decision 24 of the
  exploration).
- **Seven files wait, listed by path in the registry** with the step that clears each: `Host.ts` in both hosts,
  access's `Adapters.ts`, `Config.ts` and `SignIn.route.ts`, `ItemEditor.state.ts`, `ItemsOfRow.reference.ts`.
- **Two refusals are new to the old fixtures**: a contract's `.view.ts` and a model's `.test-layer.ts` are each a
  kind of another layer. No file of the repository was either.
- **The export keys did not change** (decision 5): each of the nine keys names the same thing at its file's new
  path. The ontology's enrolment names `ModelAllowance.port.ts` by path and was rewritten with it.

## Choices made in steps 5 and 6

- **Fifty kinds.** Step 5 adds `event`, `state`, `transition`, `union` and `sealed`; step 6 adds `host`, `cron`,
  `singleton`, `cli`, `toolkit`, `mcp`, `route` and `config`. `ItemEditor.state.ts` and `SignIn.route.ts` are held
  now, so five files wait, all for step 7.
- **Decision 2's three checks** hold of any file ending `.event.ts` or `.command.ts`: the block's tag is the stem,
  the block is exported as `Event` or `Command`, a model's file exports `evolve` or `decide`. A contract's command
  needs no `decide`. No file of the four layers picks `Event` or `Command` by name out of such a file, a type
  included. The helper a command's file may also export is not refused, since the law asks for names and forbids
  none.
- **The allowance stays**, as the brief's rabbit hole says: an event or a command in its decider's file is still
  kept, and no file of the packages has either ending yet. A misplaced event is now sent to `<Tag>.event.ts`, no
  longer to its command's file. The allowance is still there after step 9 (see that step's choices).
- **Decision 8a's count** is on the two kinds the registry gives a folder, a command and an event: more than five
  in a module outside `commands/` or `events/` is refused, and so is such a folder with five or fewer.
- **`.live.ts` is refused as no kind. `.handler.ts` keeps its row**: ten files of the packages are the endpoint
  handlers it names, and they go when `alchemy-domain-uptake` replaces them. Nothing can tell a block's Live written
  in a `.handler.ts` from those by its name, so that half of the retirement is held by review until then.
- **A model's merged Live in `<Model>.model.ts`** is written into the `model` row's description. No package has a
  Live yet, so no check reads it.
- **The law was run on the experiment's model**, copied into a throwaway package: 67 files, all held, with its
  `Import/commands/` of seven and `Import/events/` of nine.
- **Tests are not read**, as before: a test that picks `Event` by name is not refused.

## Choices made in step 7

- **`ItemsOfRow.reference.ts` keeps its name**, his call on 2026-11-27 against the rename decision 7 first gave:
  the model's proofs read every `.context.ts`, and the file imports a rule. The registry has a `reference` row,
  fifty-one kinds in all.
- **The registry names no file by its path any more.** The list of files that waited is gone with its last line.
- **Access's `./Adapters` export key is dropped.** Nothing imported it, and its file is now part of
  `Access.host.ts`, which `./Host` names. Decision 5 leaves keys as they are; this one had nothing left to name.
- **`./Host` and `./Config` keep their keys** and name the renamed files.

## Choices made in step 8

- **`Import` is the experiment's module, with what main gained since put back in.** The package had moved after the
  experiment's copy: `NotPermitted` names the role it needs, `ImportNotFound` answers another organization's id, and
  each `decide` asks the role, then the organization, then the state. Each is in the new files as main has it.
- **Six field types are the experiment's, not the old file's**: `ActCounted`'s `row` is `RowKey` and its `label` is
  `Label`; an open import's `changes`, `confirmedAt`, `lastGroup` and `topGroup` are `Change`. Each already held of
  every value the commands let in. `Label` moved to `Review/Change.schema.ts` so an event can read it.
- **The four decisions keep their one file each** and read the import through its new files; step 9 splits them.
- **Four export entries are new**, for the one file of another package that builds these values
  (`catalog/web`'s `ReviewModelFold.fold.test.ts`): `./ImportRejection`, `./ActCounted`, `./GroupCounted`,
  `./ImportStaged`. No key changed.
- **82 mutants name a command's file now**, not 60: the role and not-found change had added 22. Thirty of the
  decisions' mutants changed too, where their text builds `ActCounted` or `GroupCounted`.
- **The proofs' and Verify's inputs** in `packages/catalog/model/turbo.json` read the six new endings.

## Choices made in step 9

- **`Row`, `Group` and the four decisions are the experiment's files**, with main's role and not-found refusals put
  back into the four `decide`s. A decision's command file holds its `decide` (`Review/DecideRow.command.ts`), its
  rules are `Review/<Decision>.transition.ts`, and the rejections several of them return are
  `Review/Review.rejection.ts`.
- **Shared files stay the package's.** The experiment had also reworked `Actor.context.ts` (a branded class),
  `Session.middleware.ts`, `Catalog.api.ts` and the comments of `Change.schema.ts`. None is a block this goal moves,
  so they are left, and `Change.schema.ts` gains only `Label` and `UNDO_LABEL`, which the new files read.
- **Field types are the experiment's**, as in step 8: `RowDecided` and `GroupDecided` carry `importId` as
  `ImportKey`, where the old files had `S.String`.
- **Twelve export entries are new**, each for a file `catalog/web`'s fold test reads. No key changed.
- **All 147 mutants of the decisions are carried across by a script**, which matched each one's text without regard
  to line breaks, since the experiment wraps some lines and reads a row's helpers through `RowState.`. Six now name
  `Row/Row.state.ts`, where `holdsThisAct` and `tookThisUndo` are. Each of the 229 lands exactly once, counted as the
  runner counts. Run: the sample of 9 and all 49 of the two group decisions, every one `same`. Not run: the 92 of
  the two row decisions (about three minutes each) and 73 of the import's.
- **block-files' allowance is not taken out.** `packages/usage/model/src/Allowance/Allowance.aggregate.ts` still
  declares an event and a command in its aggregate's file, and that context is not in this goal's SPEC. It comes out
  when that file is split. Split on 2026-11-29, and the allowance taken out
  ([module-kinds-everywhere](../module-kinds-everywhere/PLAN.md), step 2).

## Choices made in step 4

- **`boundaries` asks the registry after its own row has allowed the package.** Each import of a context's package,
  from the `src` of another context package or of an app, is resolved through that package's `exports` to a file
  (decision 5), and the file's ending names its kind. The importer is its layer, or `app`; a workspace that is
  neither (the ontology package, a web kit) has no row in `importedBy` and is not asked.
- **`import type` is not asked**, as the experiment's reading had it: it loads nothing. An import that marks each
  name `type` inside the braces still loads the module, and is asked.
- **A test is not asked.** A screen's test may stand a port's in-memory twin up. No test of a web package does
  today.
- **An entry whose file has no ending the registry knows is not refused here.** `block-files` refuses that file
  where it sits. A file under an older ending (`.store.ts`) is asked as the kind it was renamed to.
- **Nothing in the tree is refused**: `check-boundaries OK  31 workspaces`. Seen to bite on the real tree by adding
  `import "@inventory/catalog-model/ImportStore"` to `packages/catalog/web/src/Draft.atoms.ts`, which was refused
  as a `.port.ts` file a web package never loads, and taken out again.
- **The reader of imports says whether each is type-only** (`readWrittenImports` in `internal/importsCode.ts`);
  `readImports`, which the other laws call, is that list's specifiers.

## Benjamin's

- Answered on 2026-11-28: `packages/usage/model` is split by
  [module-kinds-everywhere](../module-kinds-everywhere/PLAN.md), step 2, and the allowance comes out there. Nothing
  of this goal is left for him.


On 2026-11-27 he answered the order for steps 8 and 9: "module-kinds first". The catalog
model's blocks move now; `alchemy-domain-uptake` writes its later briefs against the new homes, and a branch of it
open on those files is rebased over the move.

## Closing note

Done on 2026-11-29.

What changed: a file of a context's four layers has an ending the registry of kinds knows (51 kinds), and two laws
read that one table. `block-files` refuses a file whose ending names no kind, or a kind its layer does not hold, and
holds an event's and a command's file to its tag, its export names and its folder. `boundaries` refuses an import by
the kind of the file it loads, so a screen that loads a port, a handler, an in-memory twin, a policy or a saga fails
`bun run check`. The nine ports are `.port.ts`, both hosts are `<Model>.host.ts`, and every event, command, state,
transition and union of the catalog model is in a file of its kind, read as a namespace. The export keys did not
change.

What was learned: resolving an import through `exports` was enough to leave 150 keys and 312 imports alone
(decision 5). The doors cost nothing to close because no import crossed one; the law is for the first that would.
The experiment's files were the pattern but not the source: main had moved under it twice (the role and not-found
refusals), and each move was put back by hand.

Not as the SPEC asked, and said here so the status does not hide it:

- **The lock was written again once.** Verify, which runs in `check:full` only, was not run on steps 8 and 9; its
  first run after them, in the re-pin of the Alchemy packages (pull request 66), wrote eight rules in the text main
  now declares them in, having proved each says the same as the one locked. The constraint asked for byte for byte.
- **Not run**: the 92 mutants of the two row decisions and 73 of the import's after the move; `check:full` on steps
  1 to 9 as each merged. It ran in pull request 66, and on step 4: 130 tasks of 130, the lock untouched.
- **Left for [module-kinds-everywhere](../module-kinds-everywhere/PLAN.md)**: `block-files`' allowance for an event
  or a command in its decider's file (its step 2), and the packages outside a context.

Seen on screen on 2026-11-29, after the closing note was first written, on a second dev server over a fresh
database (the worktree's own, from `.dev.vars.example`, no AI key), signed in as Dana Whitfield, Admin of Example
Works (test): pressed "Use items_messy.csv" and Review read "200 rows read", Ready 155, Needs a decision 24, Cannot
import 21, All 200; pressed "Import 155, skip 45" and the dialog read "Import 155 items?"; pressed "Import 155
items" and Result read "Imported 155", "Not imported 45", "Already there 0", "All 200"; the Items page read
"155 items".

## What the experiment left unchecked

- The saga's "a defect ends it `Died`" has no story; the check for "an act has reached this row" is written two
  ways; `under` could fold into the `act` field record. None touches a package file this goal moves.

## Catalog mutation results

The [December 21 run](history/2026-12-21-catalog-mutants.md) caught all 338 catalog
mutants. All 229 keys from the model move were present. The historical list above
records what was run in November.

## Registry checks on December 21, 2026

On main at `301baff581`, the CLI's `Kinds.schema.ts` defines the schema and the `kinds` table.
The 101 tests in `BlockFiles.test.ts`, `Kinds.test.ts` and `ModuleFolders.test.ts` passed together.
The cases in `BlockFiles.test.ts` cover an unknown ending, named imports of Command and Event,
a file named Closing declaring Closed and six command files outside their folder.

In a separate worktree at that commit, adding `packages/catalog/domain/src/Item/KindProbe.thing.ts`
made `bun run beep laws block-files` reject the unknown ending. Removing the probe brought the
same check back to green across 4,570 files in 119 packages. The root check runs this law through
`ledger-laws:check`. A search under `packages` excluding `node_modules` found no files ending in
`.store.ts` or `.gateway.ts`.

These checks leave the November lock rewrite and the missing checks at individual steps on record.

## Replaying the November checks

On 2026-12-21 the replay of `bun run check` at `fb2e57d740` failed in
`@inventory/catalog-model#lint`. Oxlint 1.94.0 reported `no-loss-of-precision` at
`packages/catalog/model/test/SheetLayout.test.ts:42:23`. The run stopped after 59 of 84 tasks
succeeded. Both `check` and `check:full` include lint.

The parent `b7e65063bb` and all seven snapshots below contain the same test file
(`cf22733e62c56411d2a3249cb114a8bb86c6644b`). Running the pinned linter on each copy
reproduced the same error. The documentation check passed at each of the seven snapshots.

| Snapshot | Revision | Standard tasks (cached) | Full tasks (cached) |
| --- | --- | ---: | ---: |
| First slice | `fb2e57d740` | 119/119 (61) | 130/130 (108) |
| New kinds | `be155a454f` | 119/119 (56) | 130/130 (115) |
| Host names | `94d347bfc8` | 119/119 (46) | 130/130 (111) |
| Import module | `8033168a0e` | 119/119 (79) | 129/130, then 130/130 (117) |
| Renames | `dd147b1efa` | 119/119 (109) | 130/130 (118) |
| Remaining model | `d9d42b6737` | 118/119, then 119/119 (106) | Interrupted, then 130/130 (114) |
| Laws and boundaries | `992143b5ff` | 119/119 (0) | 130/130 (108) |

Commit `a47d6d1deb` changed the input from `123456789012345678` to `123456789012345680`
and kept the expected text `123456789012346000`. Applying that hunk alone at the old path
made the first slice's catalog lint pass. With only that correction, `bun run check` at
`fb2e57d740` passed all 119 tasks, including seven catalog proofs. The catalog fast suite
reported 288 passes and two expected failures. The full check passed all 130 tasks. Catalog
Verify passed, and the sample caught all nine catalog mutants without a timeout. After each
run the diff matched the correction byte for byte. The corrected test also passed lint on main
at `c9e6f3085c`. These are retrospective checks. The full per-step criterion remains open.

At `8033168a0e`, the first full run failed on the undone fix in `Rematch.slow.test.ts`.
The local D1 connection closed during a statement (`UND_ERR_SOCKET`). Verify rewrote four
`Import` rule sources in the catalog lock. Each matched the corresponding source in #66.
The four `Row` sources stayed at their original values. The resulting lock blob was
`cc4f0b676318dc70620660322a224e83db4cc253`. It differs from both the original lock and #66.

After saving that diff and restoring the original lock, the full retry ran the slow tests again.
The rematch case passed. Verify replayed its cached result, so the clean diff on the retry
cannot establish that Verify left the lock alone. The original exception covered only #65.

The full run at `dd147b1efa` (#61) reused the Verify result from `8033168a0e` (#62).
The two revisions have the same catalog model tree (`f9dbd3c95617259703d7093b31c1e83fff2517d1`).
In a separate clean checkout of #61 with its frozen dependencies, I ran
`bun run --cwd packages/catalog/model verify` directly with `UPDATE_VERIFY_LOCK` unset.
Its one test passed in 188 seconds. The lock differed from the committed bytes in the same four
`Import` sources. Comparing the two rewritten files with `cmp` found them identical.

On December 21 Benjamin accepted these two four-source rewrites only. Neither snapshot
passed the original byte comparison. The four `Row` sources stayed unchanged in both.

On main at `822ab45bf0`, after #2219 changed the catalog search inputs, I ran
`bun run --cwd packages/catalog/domain verify` directly with `UPDATE_VERIFY_LOCK` unset.
The test passed in 378 seconds. Before and after the run,
`git diff --exit-code HEAD -- packages/catalog/domain/test/Catalog.lock.json` returned zero.
The lock blob was `386949cacc9f84556275c09ca19d18c3f5a7276d`.

After the dependency update at `1ad6e48c18`, I installed the frozen lockfile with Bun 1.4.4
and scripts disabled. I ran the same Verify command directly with `UPDATE_VERIFY_LOCK` unset.
Its one test passed in 345 seconds. The lock had the same blob as above before and after
the run. The diff was empty and the checkout stayed clean.

At `d9d42b6737` (#65), the first standard run lost the local D1 socket on the second
draw of the batch property in `packages/drivers/d1/test/D1.test.ts`. The input was one write.
I replayed `[0,"-7016935554455275",1,0,[],"PropertyError"]` in a temporary copy of that test
at the same revision. The replay command exited 1 with `PropertyPassed`, meaning that the
expected failure did not recur. After removing the copy, all 12 tests in the three D1 files
passed. This separate run cannot stand in for the complete check.

The standard run passed 118 of 119 tasks. The first full run stopped after 118 successes
in a partial count of 120 tasks. Its Verify run left the same eight changed sources as #66.
I saved the diff and restored the committed lock before retrying. The only remaining change
at the start of the retry was the December 5 correction.

The full retry passed all 130 tasks. Turbo replayed the cached Verify result, so the clean
lock on that retry gives no new evidence about the original rewrite. The standard retry
passed all 119 tasks. After each run the diff matched the literal correction byte for byte.

At `992143b5ff` (#68) the standard check ran all 119 tasks without a cache hit.
The full check ran Verify uncached and the catalog sample caught all nine mutations
without a timeout. The diff after each check matched the literal correction exactly.
Removing it left the checkout clean.

All seven snapshots now have successful standard and full runs with the stated
correction. These runs preserve the original lint failure and the three lock exceptions.
The separate checks on current main still need to pass.

## Host files and registry lookups

On main at `e8443c627e`, `packages/access/host/src` held `Access.host.ts` and `Auth.config.ts`.
It held none of `Host.ts`, `Config.ts` or `Adapters.ts`. The catalog host had
`packages/catalog/host/src/Catalog.host.ts`. The CLI's `registeredKind` returned the `host` row for
both hosts and the `config` row for the auth file.

All 67 keys in `kinds` were endings. For each key, a Bun assertion compared the row with the result
of `registeredKind` for both `packages/first/src/One.<key>.ts` and `packages/second/src/Two.<key>.ts`.
All 134 lookups returned the corresponding row. The CLI tests in `Kinds.test.ts`, `BlockFiles.test.ts`
and `ModuleFolders.test.ts` passed on the same commit, 70 in the first project and 31 in the second.

## Replaying the model move on December 21

The committed lock and the file Verify leaves on disk tell different parts of the story.
The Git blob for `packages/catalog/model/test/Catalog.lock.json` was
`e84667286fd4150163bd4243c8cbe3e05152c508` before #59 and at the merge commits for
#59, #60, #61 and #65.

I checked out #65 (`d9d42b6737`) in a separate worktree and installed its frozen lockfile
with Bun 1.4.4 and install scripts disabled. With `UPDATE_VERIFY_LOCK` unset,
`bun run --cwd packages/catalog/model verify` passed its one test in 254 seconds.
The working tree then showed eight changed lines in the lock. Four belonged to Import
and four to Row. The resulting blob, `104b439bb44afa99be1ab2c7a1b0857b3a77fcf0`,
matched the file committed in #66 (`e367301238`) byte for byte. The rewrite reproduces
before the dependency upgrade. The original unchanged-lock requirement failed.

At #65 all 13 event and 11 command declarations lived in their respective
`.event.ts` and `.command.ts` files. The three aggregates read their states from
`.state.ts`. Each aggregate and each of the four decisions imported its transitions
from a `.transition.ts` file. The four `.union.ts` files held ImportCommand,
ImportEvent, RowEvent and GroupEvent. The port also declared its own result type
`EditOutcome` in `ItemStore.port.ts`. That type has since left the catalog domain.

Benjamin accepted the eight changed rules alone on December 21. On main at
`c9e6f3085c`, `bun run --cwd packages/catalog/domain verify` passed its one test in
506 seconds with `UPDATE_VERIFY_LOCK` unset. The lock's Git blob was
`386949cacc9f84556275c09ca19d18c3f5a7276d` before and after the run.
`git diff --exit-code HEAD -- packages/catalog/domain/test/Catalog.lock.json` exited zero.

## The 229 mutants from the move

I matched the keys in `packages/catalog/model/mutants/mutants.json` at #65 against
`packages/catalog/domain/mutants/mutants.json` at `301baff581`. All 229 keys remained.
The latter file and the 14 source files these cases change were identical at `c9e6f3085c`.

I ran `bun run beep mutants packages/catalog/domain --all --jobs 1` at `301baff581`.
Each of the 229 keys had one result. Rules caught 139 changes, proofs caught 44
and stories caught 46. Of those results, 223 matched the expected verdict and six
improved on it. Three cases that originally expected a rule now ask only for a story.
Rules still caught all three, `stage-viewer`, `stage-staged` and `stage-f-by`.

These counts cover the original keys. The [full catalog run](history/2026-12-21-catalog-mutants.md) caught all 338 cases.
The full repository check runs a sample through `mutants:sample`.

The [December 21 readback](history/2026-12-21-catalog-mutants.md#full-check-on-december-21)
covers the standard, documentation and full checks alongside the seven replays above.
