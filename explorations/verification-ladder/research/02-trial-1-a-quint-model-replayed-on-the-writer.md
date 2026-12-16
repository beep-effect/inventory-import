---
type: Research
title: "Trial 1: a Quint model replayed on the writer"
description: "Trial 1 of the verification ladder: the confirm writer and the take-back walk modelled in Quint across requests, checked with TLC, each rule seen failing on a planted break in the model, and the model's traces replayed on the real sagas, where a planted break in the writer and one in the walk were caught and the code as it is passed."
---

# Trial 1: a Quint model replayed on the writer

Run on 2026-12-09 in the scratch experiment `scratchpad/experiments/protocol-replay`, on branch
`verification-ladder/trial-1` from `origin/main` at `67e54d790`. Everything below was run and read on this machine
that day, unless it says "not verified".

## What was asked

Benjamin's three decisions for this trial: model only what [Verify](../../../docs/verify.md) leaves out, the confirm
writer and the take-back walk as a protocol across requests
([decision](../decisions/2026-12-09-trial-1-models-only-what-verify-leaves-out.md)); write it in Quint and check it
with TLC ([decision](../decisions/2026-12-09-trial-1-is-written-in-quint-and-checked-with-tlc.md)); replay its traces
on the real writer through a thin driver of our own
([decision](../decisions/2026-12-09-trial-1-replays-its-traces-on-the-real-writer.md)). The trial is done when a
planted break in the real writer or walk is caught by a replayed trace, and the code as it is passes.

## The protocol, as the code has it

There are two writers of items. D1's (`ImportStore.adapter.ts`, `commit` and `takeBack` in
`host/src/internal/importConfirm.ts` and `importTakeBack.ts`) writes a confirm, and takes it back, each in one atomic
batch whose every statement checks the same condition; it has no stop partway, so the trial does not model it. The
catalog's own model writes and walks items in sagas, in steps that each commit on their own. That is what Verify
skips (`WriteOnConfirm` by name) or only searches (`TakeBackItemsOnTakenBack`), and it is what the trial models.

**The writer.** `ConfirmImport` is sent with the confirm's id as its command id, so a second press of the same
confirm is answered from the first. The import's guard (proved by Verify) refuses a confirm of an import already
confirmed. `ImportConfirmed` triggers `WriteOnConfirm`, which starts `CreateItems` under the key
`<organization>/<confirm>`: a second start under that key is the same run. The run reads the import and the staged
plan on every replay (outside any step) and dies if the import no longer stands confirmed with this plan. Then, one
durable step a piece of 64 rows:

1. Send each row to its item: `CreateItem` with the command id `CreateVersion(confirm, row, part)`. A second send of
   that id is answered from the first; a create of a stored item records nothing (proved by Verify). Rows of one SKU go
   one after another, 16 SKUs at once.
2. Wait until `ItemRows` has written the row of every item sent (`caughtUp`, 60 seconds).
3. Record the piece's outcomes (the step's result, in the engine's journal).

Last, a step sends `MarkItemsWritten` with the command id `items-written/<confirm>`. Until it lands, the import's
guard refuses a take-back (`ItemsStillBeingWritten`, proved by Verify).

**The walk.** `TakeBackImport` records `ImportTakenBack` at the next change. `TakeBackItemsOnTakenBack` starts
`TakeBackItems` under `takeback:<import>:<change>`. Its first step reads what to walk from `HeldItems`, which reads
the rows `ItemRows` holds, and reads nothing if the take-back is no longer the import's last or its walk is already
recorded. Then a durable step a piece of 64: send `RemoveItem` (or `RestoreItem` for a replacement) with the command
id `takeback:<import>:<change>:<item>:<version>`; the item removes itself only while it is on the version the create
made (proved by Verify), so an edited item is kept. Wait until `ItemRows` has written every row changed. Last,
`MarkItemsTakenBack` with `items-taken-back/<import>/<change>`; until it lands, the import's guard refuses a reopen.

**What makes a step safe to run twice.** The policy's start is keyed; each command a saga sends carries a command id
built from what it does, so a second send is answered from the first; each item refuses what would change it twice;
the engine keeps each finished step's result. **What is stored between steps:** the import's state, each item's
state, `ItemRows`' rows, the staged plan, and the engine's journal. **What orders the two sagas:** the import's
guards, and the two waits on `ItemRows`, which make sure the walk's read (through `HeldItems`) sees every item the
writer made before the import is marked written.

## What was built

All in `scratchpad/experiments/protocol-replay`; nothing outside it changed.

**The model** (`model/confirmWalk.qnt`, 260 lines). One import of two items. One state record: the import's phase
(Open, Confirmed, Written, TakenBack, Walked), each item (Absent, Stored, Edited, Removed), its create count, the
create command ids used, the rows `ItemRows` holds, and the runs of each saga. Seven actions, each one call of the
driver: `press`; `settle` (every run goes as far as it can with `ItemRows` held back); `project` (the same with
`ItemRows` let through); `edit` (someone changes a stored item); `takeBack`; `retryWriter` and `retryWalk` (a run
started again from the top). What Verify proves of the aggregates (a second create changes nothing, a removal only of
an unchanged item, the import's guards) enters as a condition of a step, never as a rule. The four rules, from
`CLAUDE.md`'s "Rules for an import" and the code:

| Rule | Says |
| --- | --- |
| `writtenAtMostOnce` | No item records two creates |
| `takeBackLeavesNoUnchangedItem` | A take-back whose walk is recorded, after any stop and retry, leaves none of the import's unchanged items stored |
| `noCreateAfterTakeBack` | A confirm and a take-back of the same import never both complete on the same items: nothing is created once the take-back is pressed |
| `confirmedOnce` | Two presses of the same confirm record one confirm |

Six instances of the module plant breaks in the model: `noWait` (the writer's piece does not wait for `ItemRows`),
`noConfirmKey` (the confirm's command id and the import's guard gone), `createTwice` (the item's command id dropped
and a create of a stored item made to record again), `lateWriter` (the writer's guard and the item's command id both
dropped), and `noRunGuardOnly` and `noItemKeyOnly` (each of those two alone).

**The traces.** 80 traces of the model as coded, 12 steps each, written by Quint's simulator with `--mbt` and kept
as files in `traces/` (the command line is in the test's header and the note). 61 of them press Take back, 67 start
the writer again, 8 start the walk again, and 41 reach a recorded walk.

**The driver** (`ProtocolReplay.ts`, `Trace.schema.ts`, `test/ProtocolReplay.test.ts`, with a copy of the tests' session layer; about 650 lines). For each
trace it builds the catalog's model as `TakeBackHosted.test.ts` does (`Catalog.layer(CatalogHandlers)` on the memory
host, with the ports' twins), stages the import and its plan, plays each action, and after each step compares the
import's phase, each item's state and the rows `ItemRows` holds with the model's state. It reads the traces through
Effect Schema and passes the scratch check (the type-checker with the Effect diagnostics) and the laws the editor
hooks run. `bun run check:changed` was run once and stopped at this lane's 20-minute limit; before it stopped it
failed three laws on the driver (`or-die`, `comment-paths`, `unions`), which were fixed and each then run alone and
passed. The rest of that check did not finish, so it is not verified. `@firfi/quint-connect` is not used. After the last
replay run the driver was changed for two Fallow findings on the pull request, `fallow/code-duplication` (the copy of
the tests' session layer, `EveryoneStillIn.ts`, now a few lines in `ProtocolReplay.ts` built from the kernel's
`SessionLookup`) and `fallow/high-crap-score` (`play`, now one function per action under a `Match` dispatch); the
changed driver was not run locally, and the pull request's CI is its check.

## What was seen

### The model, checked with TLC

`quint verify --backend=tlc --main=<instance> --invariant=<rule> model/confirmWalk.qnt`, one run at a time. Each
run took 8 to 12 seconds of wall time, nearly all of it starting the JVM and compiling to TLA+; TLC itself reports 0
to 2 seconds.

| Instance | Rule | Result | States TLC found |
| --- | --- | --- | --- |
| `asCoded` | all four together, and each alone | No error | 758 generated, 229 distinct, depth 12 |
| `noWait` | `takeBackLeavesNoUnchangedItem` | Violated: press, settle, take back, settle; the walk is recorded with both items stored | 62 distinct |
| `noConfirmKey` | `confirmedOnce` | Violated: press, press | 3 distinct |
| `createTwice` | `writtenAtMostOnce` | Violated: press, press, run the writer again, settle | 29 distinct |
| `lateWriter` | `noCreateAfterTakeBack` | Violated: press, press, settle, take back, settle, run the writer again, settle | 117 distinct |
| `noRunGuardOnly` | all four | No error | 191 distinct |
| `noItemKeyOnly` | all four | No error | 229 distinct |

The last two rows say that the writer's guard and the item's command id each keep a writer run late, after the
walk, from creating again; only with both gone does it happen. An earlier version of the model, before the fix below,
gave 303 distinct states as coded and the same verdicts.

### The replay, on the code as it is

`bun run beep scratch test protocol-replay`: 80 traces, 1,040 steps, every step stored what the model said. About
6.4 seconds in all, 4 to 5 of them the replay.

Its first full run failed, and the fault was the model's: trace 15 edited both items before `ItemRows` had caught
up, and the model let the writer record the import written, because its wait asked only about items still
unchanged. The real writer waits for the rows of the creates it sent, which an edit does not answer. The model was
corrected (`writerCaughtUp`), TLC run again on every instance (the table above), and the traces written again.

### The trial's proof: a planted break in the real code

Each break was made in the worktree, never committed, and put back with `git checkout`.

| Break | Replay | First step named |
| --- | --- | --- |
| In `CreateItems.saga.ts`, `writePiece`: the wait `itemRows.caughtUp(...)` after the piece's sends deleted (6 lines) | 1 failed: "39 of 80 traces differ" | `trace1.itf.json`, step 5, `settle`: the model wants phase Confirmed with no rows; stored is phase Written with no rows |
| In `TakeBackItems.saga.ts`, `walkPiece`: the same wait deleted (6 lines) | 1 failed: "19 of 80 traces differ" | `trace1.itf.json`, step 10, `settle`: the model wants phase TakenBack, item a Removed, its row still held; stored is phase Walked |
| Both files put back | 1 passed, 80 of 80 | |

The writer break was run three times, the last after the driver passed the scratch check and the three laws named under "What was built", with
the same result each time. What the first break leads to, the model's `noWait` counterexample says: the import is marked written before
`ItemRows` has the rows, a take-back is then accepted, its walk reads no items, and the walk is recorded with both
items still stored. The replay stops at the first step that differs, so it names the cause (step 5), not that end.

### The same two breaks, on the existing tests and Verify

Benjamin chose that the two deletions be tried against what the repository already has
([decision](../decisions/2026-12-09-trial-1s-two-breaks-are-tried-on-the-existing-tests-first.md)). Local checks were
off on every machine that day, so each deletion was pushed as one commit off `main` in a draft pull request that was
never to merge (#1521 the writer's, #1522 the walk's), with the import and the constant the deletion leaves unused
taken out too, so that only a test or Verify could object. Hosted CI ran every partition on each; both were read on
2026-12-09 and then closed, and their branches deleted.

| Break | The catalog domain's tests | The model's proofs | Verify's search | Every other job |
| --- | --- | --- | --- | --- |
| The wait deleted from `CreateItems.writePiece` (#1521) | Passed: 168 test files, `CreateItems.test.ts`, `TakeBackItems.test.ts` and `TakeBackHosted.test.ts` among them | Passed | Passed (9m38s) | Passed |
| The wait deleted from `TakeBackItems.walkPiece` (#1522) | Passed: the same 168 files | Passed | Passed (13m57s) | Passed |

The three saga tests were read by name in each run's log; the other jobs were read as passed from the pull request's
checks. Before the rule, the lane had also run the eight test files that name either saga on the code as it is
(`CreateItems`, `TakeBackItems`, `TakeBackHosted`, `ImportBatches`, `PolicyRetries.story`,
`ImportPredict.property`, `Review.story`, `CatalogHandlers.api`): 83 tests passed in 48 seconds.

So nothing the repository holds catches either deletion: the replay found a gap, not a second witness. Without the
writer's wait an import is marked written before `ItemRows` has its rows, a take-back is then accepted, and its
walk can be recorded with the items still stored. Benjamin chose how to close it
([decision](../decisions/2026-12-09-the-two-waits-get-plain-tests-in-the-domain-package.md)): one plain test for
each saga in the domain package, and no goal for the replay.

## How far the model's actions map onto real handlers

- **One to one:** `press` is `Import.send(ConfirmImport, { commandId: confirm })`; `edit` is `Item.send(ReplaceItem)`
  on the stored version; `takeBack` is `Import.send(TakeBackImport)` with the import's last change as `seen`.
- **One call, judged:** `settle` and `project` are drains of the memory host (four rounds of `drain` and 100 ms of
  the test clock). The model computes what a drain does as a fixed point of every run's next step, written to match
  the host, not the protocol's own words. `ItemRows` is held back by refusing its port's writes as storage
  unavailable; the host keeps the refused batch and tries it again only when the next event reaches the projection's
  key, so `project` first edits a third item that no import of the model wrote. A gate that made the write wait
  instead deadlocked the host's drain as soon as two writer runs were waiting; it was dropped, and why the host
  deadlocks was not looked into.
- **A stand-in:** `retryWriter` and `retryWalk` start the real saga again under a fresh key. The engine, after a
  stop, replays a run from its journal and runs again only the step that did not finish; a fresh run executes every
  step again, the walk's read included. For the writer the two agree (it reads the import and the plan outside any
  step, on every replay). For the walk they agree only while a fresh read finds what the first found, so the model
  allows `retryWalk` only then. A stop between two sends of one piece is not played: on the memory host every send
  of a piece commits before its wait, so the driver's smallest stop is a whole piece.
- **Reached by name:** the domain package does not export its sagas, and no relative path may leave a package
  (IM-6), so the driver reads each saga's client from the built model under the key the library gives it
  (`alchemy/Domain/Saga/CreateItems`).

## What it cost

- **Time:** about two hours of wall time on 2026-12-09, from the worktree to the push, with one stop when the
  session was interrupted mid-run. Reading the code and choosing the driver's granularity took the most; the
  model took under half an hour; making the driver pass the repository's laws and the scratch check took about as long
  as writing it.
- **Tools:** Quint 0.35.0, the npm package `@informalsystems/quint`, installed with `npm install` into a folder
  outside the repository. On its first `verify --backend=tlc`, Quint downloaded Apalache 0.62.4 into `~/.quint` (it
  compiles Quint to TLA+ through Apalache), and on its first `run`, its Rust evaluator v0.8.0. **TLC needs a JVM**:
  with none, the first run stopped in Apalache's launcher, before TLC, at `exec: java: not found`; both run on Java. A user-level Temurin 21.0.13+9 from `mise`
  (`mise install java@temurin-21.0.13+9.0.LTS`, run with `mise exec`, set in no configuration file) was enough. TLC
  printed `TLC2 Version 2026.12.09.192104`. No `sudo`, nothing added to the repository's or the scratchpad's
  dependencies.
- **Keeping the model in step:** it reads five files of the domain package, which have changed often since they were
  written on 2026-11-29 and 2026-11-30 (`git log --oneline -- <file> | wc -l` on 2026-12-09): `CreateItems.saga.ts`
  23, `TakeBackItems.saga.ts` 28, `WriteOnConfirm.policy.ts` 8, `TakeBackItemsOnTakenBack.policy.ts` 6,
  `ItemRows.projection.ts` 12, and the two import commands it leans on, `ConfirmImport.command.ts` 21 and
  `TakeBackImport.command.ts` 14. Most of those changes do not touch the protocol, but nothing tells which do. The
  driver also leans on the memory host's drain and on how it gives a refused batch again, which belong to the
  library. Traces are files: after a change to the model they are written again and formatted (the formatter rewrites
  the 80 JSON files to about 37,000 lines).

## Its limits

- Two items, one confirm, one take-back. Replacements and their restores, a reopen and a second confirm, an
  earlier take-back (`since`), pieces of 64 and more than one piece, and the counts recorded on the import are not
  modelled or compared.
- The model is checked to depth 12 over every state TLC reaches from its bounds (two presses, two runs started
  again); nothing past those bounds is checked.
- Each planted break in the model was chosen knowing what it would break, and each in the code is one deletion.
- The replay runs on the memory host only. Not on D1, not on two Workers, and not in the Workers runtime.
- CI does not have the JVM or Quint: the replay test runs there from the committed traces, but the model is checked
  only where someone runs TLC by hand.
- The driver's retry is a fresh run, which does more again than the engine does; a difference the engine's journal
  would hide or cause is not seen.

## Would a race test alone have found the same break?

An opinion, not checked. A property test over the real handlers with fast-check's `scheduledModelRun`, holding
`ItemRows` back as this driver does, would likely find the writer break: it needs only press, drain, then a look at
whether the import is marked written before its rows are there, which is a short schedule. It would find it by asking
"is the import written while `ItemRows` lacks a row", a rule someone has to think of. The model's part was to make
that rule fall out of "the walk leaves nothing unchanged" and to show which guard holds which rule (the
`noRunGuardOnly` and `noItemKeyOnly` rows); a race test does not say that a guard is redundant.

## Recommendation

**Not worth a goal; worth two tests.** The protocol as coded holds every rule, and the trial found no fault in the
code. What it found is that the two waits on `ItemRows`, which are what orders the writer and the walk, are guarded
by no test and by no rule Verify reads: either can be deleted and every job passes.

The lane's recommendation, written before that was known, was that the deletions be tried against the existing
tests first, and that a narrow goal for the replay could follow if they were missed. Benjamin chose the smaller
thing: a plain test for each wait in the domain package, which CI runs with no JVM and no trace files. The replay
stays a scratch experiment. What would bring it back as a goal:

1. The model widened where Verify's guards stop ordering the sagas: a reopen and a second confirm, replacements
   restored, a second take-back with `since`. That is where a fault is still possible, and a plain test does not
   look there by itself.
2. A JVM accepted on CI, or the model checked only by hand, which would let it drift from five files that change
   weekly.
