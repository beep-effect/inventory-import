---
type: Guide
title: Break a rule and watch Verify catch it
description: The review of an import is a model whose rules Verify proves from the code that decides. What is proved and what tests hold, three rules to break with a one-line edit, the command to run, and what it prints.
tags: [verify, model, review, effect]
---

# Break a rule and watch Verify catch it

The Review screen sends row and group decisions to the Catalog model. Verify exercises the same domain
commands in memory (`packages/catalog/domain`). The model contains:

- `Import`, the import's lifecycle, which numbers every change;
- `Row`, one instance for each decided row;
- `Group`, one instance for each act on a group of rows, whatever the number of rows;
- four decisions, each recorded on the import and on one row or one group, or on neither: `Deciding` and `Undoing` for
  a row, `DecidingGroup` and `UndoingGroup` for a group;
- `Item`, one instance for each item of an organization, keyed by the organization and the key of its SKU: created,
  replaced, restored and removed, each only on the version its command names; a restore or a removal of an item
  changed since, or not stored, is accepted, writes nothing and answers `Kept`.

[ReviewBody](../packages/catalog/web/src/Review/ReviewBody.component.tsx) draws the live review and gives the review
region its press and history handlers. [LiveReview](../packages/catalog/web/src/Review/LiveReview.atoms.ts) queues
the command and reads the projected review at its receipt.

## What is proved, and what tests hold

Three kinds of rule, and one thing no rule says. Which rules there are is kept by the lock file (below); the counts
in this table are the lock's, by whose rule it is, and a test reads this table and fails on a row that differs from
the lock (`test/Proving.test.ts`).

| | Rules | How far each is known to hold |
| --- | --- | --- |
| The import's own (`Import`) | 39 | Proved for every state and every input, for each of its twelve commands and for all five decisions |
| The row's own (`Row`) | 7 | Proved, for both decisions that record on a row |
| An act on a group's own (`Group`) | 9 | Proved, for both decisions that record on a group |
| The item's own (`Item`) | 16 | Proved for every state and every input, for each of its five commands |
| The upload's own (`Upload`) | 5 | Proved for every state and every input, for each of its three commands and for the staging |
| A file staged from its upload (`StageImport`) | 7 | Proved |
| An act on a row (`DecideRow`) | 27 | Proved |
| Its undo (`UndoRowStep`) | 29 | Proved |
| An act on a group (`DecideGroup`) | 20 | Proved |
| Its undo (`UndoGroup`) | 15 | Proved |
| Between an import and one row, one group, or its upload | 3 | Proved: every decision that records on both keeps it |
| Over every import, row and group at once | 9 | Searched: every sequence of up to three commands over two of each, and 200 longer walks; on a pull request one of each (goals/ci-speed, step 17); every night 5,000 more on a new seed. Never proved |
| That every upload begun ends | 1 | Searched, in the same sequences: each is run until nothing reacts and every scheduled command came due, and no upload is then still on its way. Never proved |
| That each command can be taken | 22 | Reached: one sequence of commands was found that gets there. Not a proof, and it says nothing of any other sequence |

**A proved rule says what never happens.** It is proved from the code of `decide` and `evolve`, for every state the
schemas and the invariants allow and every input, not sampled by a test.

**No rule says that a valid act is taken.** A `decide` that refused everything would keep all 177. That an act is
recorded, with the events it should record, is held by tests: the stories (`test/Review.story.test.ts`,
`test/Group.story.test.ts`, `test/Item.story.test.ts` and `test/Upload.story.test.ts`, with at least one for each of the seventeen commands),
and the property that drives the model with the review region's own presses
(`packages/catalog/web/test/Review/ReviewModelFold*.fold.test.ts`). Verify checks reachability in its three-command search
and longer walks. A fixed memory-host story stages and confirms the import, records the written items, takes it
back (the registered walk records `ItemsTakenBack` in the same step), and reopens it. The story requires the event from each command. Verify and
the nightly search use that witness for take-back and reopen reachability and require the search to reach the
other commands.

**A press over a group, and the group's undo.** A press on a row a group in force covers either changes how the row
reads or it does not. When it does not, it is no change: nothing is recorded, and when the group is taken back the row
gives up the group's effect with the rest (Benjamin, 2026-11-22: "No change, Ana's undo applies"; the story "a press
that leaves a row reading as it reads is no change"). When it does, the row keeps that person's whole decision, the
group's effect included, after the group is taken back, and the screen names it ("Row 14 stays whole"). The Review
screen keeps the later decision. A review region given no recorded history, such as the one in the component gallery,
restores the row as it was before the group. The fold test "row 14 stays whole" checks this case separately. The
[two-reviewer journey](../apps/inventory/cli/src/commands/Journey/TwoReviewers.command.ts) checks it on both screens
after a reload.

Which of the two a press is, the model cannot tell: it keeps no reading of a row through its groups. The sender says
it, in `DecideRow`'s `covered` (a group in force covers the row since its own decision) and `asItReads` (the press
leaves the row reading as it reads). Both are the sender's word, as `saw` is not: the screen must work them out from
what it has received, as the fold's property does.

Because they are the sender's word, the covered "no change" is answered only after the checks of what the sender saw
and of the matching pass. A screen that is behind reads the row through a group as it read before another person's
act, and its press would otherwise be lost as "no change" over a decision it never saw; refused instead, it is held
and shown beside that decision (2026-11-22: "Same: hold, show both"; the story "a press from a screen that is behind
is held, not lost as no change"; the matching half has its own, "a covered press made on an older matching is held
too").

`covered: false` is the sender's word too. The press that leaves the row's own instance as it is (the same text, made
on the same matching), with no group over it, is no change when its sender has seen what the row holds, or when no
group was made since the row's own decision:
then the row cannot read through a group the sender has not seen it under. From a screen that is behind after a group
(the row's later decision was undone, and the group covers the row again) the same press would put the row's own
decision over the group, so it is refused with what is there and held (Benjamin, 2026-11-22: "Hold it when behind";
the story "a press that matches what the row holds is held when its screen is behind a group").

What follows was settled by one rule and not asked (the decision log lists each, for Benjamin to overrule): a press
from a screen that is behind is never dropped without a word and never applied; it is held and shown.

One of them is a row's undo from under a later group: Dana's decision is under Ana's group in force, so Dana's undo is
refused naming that group (`GroupedAfter`), nothing is recorded, and once the group is taken back the same undo is
taken. A region given no recorded history takes the step back at once and restores the row to its earlier value, so
the group's effect goes from that row while its other rows keep it. The fold's test "a row's undo under a later group
is refused naming the group, and taken once the group is taken back" shows it.

- The same text made again on a newer matching is a change, and is recorded on the matching now. Whatever it decides,
  a press made on an older matching is refused.
- A row's decision is not taken back from under a later group in force that covers the row: `UndoRowStep` says
  `covered`, from a screen that has every group act, and is refused `GroupedAfter` as a group's undo under a later
  group is. Once the group is taken back, the undo is taken.
- A refusal says what happened: `DecidedSince` when someone decided the row since, `PutBackSince` when what the sender
  saw was taken back and an older decision is there again, `NoLongerThere` when nothing is.
- A covered press sent twice is written once: the row holds that very act (the sender's, under the same step, with the
  same text), and the second is answered with nothing new recorded.
- An undo sent twice is written once too. A row keeps the last undo it took (the change taken back, the step it was
  pressed in, who pressed), whatever is decided there afterwards, and the same undo sent again is answered with
  nothing new recorded, not `NotYourStep`: also when an act on a group, or a confirm and a reopening, landed between
  the two sendings, which the copy cannot have seen. Three rules of `Undoing` say the row keeps each as the act said
  it. The limit: a row keeps its last undo only, so a copy that arrives after another undo on the same row is
  refused `NotYourStep`, with nothing wrong stored. Keeping every undo is past what the prover reads: a text of them
  looked into with `includes` leaves every rule "not read", and a list in the state is proved for short lists only.
- A press drawn before an undo on the row is refused `UndoneSince`, naming who took the undo and of which change.
  After an undo the row holds exactly what it held before the decision taken back, so a late copy of the very press
  that was taken back, or a press from a screen that has the older decision and not the undo, names what the row
  holds. `DecideRow` therefore says the last undo its screen has of the row (`sawUndone`), and a press that does not
  have it records nothing.
- The same press sent again after a match landed is answered as the first time on a row no group covers too: the row
  holds that very act, and the copy is not told it was made on an older matching. So is the same press sent again
  after an act on a group, or a confirm and a reopening, landed between the two sendings, as an undo's copy is: it
  is known by the row holding it (this step, from this person, with this text on the matching it was made on).
- A row's undo is made on the matching now, as a row's act is: it puts another person's decision back on the row,
  and from a screen that has not received a match it is refused `MatchedSince` and held.
- `GroupedAfter` carries the import's last group in force, the one to take back first. For a row's undo that is the
  group over the row or one made after it: the model keeps no reading of a group's rows and cannot say which.
- A row's undo of a decision the row holds again, from a screen that has not received the undo that put it back, is
  refused `UndoneSince`, naming who took that undo and of which change. Dana keeps row 12, Ana leaves it out and
  takes that back: the row holds Dana's keep again, as her screen shows it, though her screen has neither of Ana's
  acts. `UndoRowStep` therefore says the last undo its screen has of the row (`sawUndone`), as `DecideRow` does; her
  undo is held, and taken once her screen has Ana's undo. A rule of `Undoing` and a story hold it. `UndoneSince` is
  the answer only there: the check comes after those of the opening, the last act on a group and the row's own
  decision, and before those of the matching and of a group over the row. If the row holds another decision
  by then (Ana left it out again), the undo is refused `NotYourStep`; after an act on a group it is refused
  `GroupedSince`, after a confirm and a reopening `ConfirmedSince`; and a copy of an undo the row already took is
  answered with nothing recorded.
- A group's undo that would otherwise be taken, from a screen that has not received every change of the import, is
  refused `ReviewMovedOn`, naming the import's last change, as a group's act is. Ana's group covers row 14, Dana types 8 on it, and Ana, whose screen
  has not received the 8, takes her group back: before, the undo was taken, and Ana learned only afterwards that
  row 14 stays as Dana decided it. Now `UndoGroup` says every change its screen has (`seen`); her undo is held, and
  taken once her screen has the 8. Taken, it still touches no row: a row decided since keeps that person's whole
  decision ("Row 14 stays whole"), and the screen names such rows from the rows it holds; the answer carries the
  group's undo and its number, not the rows. The check is of the whole import, not of the group's rows: the model
  keeps no reading of a group's rows, so a change on any row that the screen lacks holds the undo. A rule of
  `UndoingGroup` and a story hold it. `ReviewMovedOn` is the answer only there: the check is the last one before
  the undo is recorded. From such a screen the undo is refused `ConfirmedSince` after a confirm and a reopening,
  `NotYourStep` when the group is not its sender's or was taken back already (a second sending of the same undo
  too), `DecidedBeforeTheConfirm` when a standing confirm was made after the group, and `GroupedAfter` under a later
  group in force, each before what the screen has is asked.

With these, no press from a screen that is behind on what its command names is taken.

**Nothing evaluates a rule while the app runs.** What refuses a state is the code of `decide`. A proved rule means
that code cannot break it.

## Run them

```bash
bun run --cwd packages/catalog/domain prove
```

Seven files: the import over its own commands, the group under the two decisions that record on it, the row's
starting state, and the four decisions. About half a minute together on a busy machine (the longest, `Undoing`, about
twenty seconds; the group's and the row's a second or less). `bun run check` runs them as the `prove` task. The row is
not proved under its two decisions in its own file, as the group is: that report takes about three minutes and proves
no rule the decisions' own files do not.

```bash
bun run --cwd packages/catalog/domain verify
```

The whole model runs every proof again, then searches three-command sequences and longer walks. `bun run check:full` runs it as the `verify`
task. Turbo replays both until something a result depends on changes: a rule file, a decision, the kernel files they
import, the pinned library, a patch to it (`packages/patches`), or the version of Effect or of the solver that
`bun.lock` resolves.

One file alone:

```bash
bun run --cwd packages/catalog/domain prove test/Import.prove.test.ts
```

Two more tasks hold the model, both in `bun run check:full`:

- `bun run --cwd packages/catalog/web fold` and `bun run --cwd packages/catalog/web fold:second`: the property that the
  model, fed the review region's presses, holds what the region decides (`test/Review/ReviewModelFold*.fold.test.ts`).
  Each of its three long properties is walked in two files, which generate the same 25 cases from one seed: the plain
  name walks the 13 at an even index, the name ending in `OddCases` the other 12. `test/support/reviewModelFoldHalves.ts`
  holds what each half and the whole property did, and a test holds the halves' sum to the whole. The files are in two
  sets, so CI can give each a runner, with one half of each property in each: `fold` runs `ReviewModelFold` and the
  three `OddCases` files, `fold:second` the three others. Each of the long properties' 25 runs presses 60 to 90
  numbers on the messy sample, for one person or two. Three presses in ten send every row `act` wrote, the rest only
  the rows a press changed. With two people, two numbers in five that press on one row press on a row the other
  person's last press wrote, so presses meet on the same rows; and four in ten are first sent from a screen that has
  not received the other person's last act, or any of their acts since its own: the model refuses them
  (`GroupedSince`, `DecidedSince`, `PutBackSince`, `NoLongerThere`, `UndoneSince`, `ReviewMovedOn`, `NotYourStep`) or
  answers "no change", nothing is recorded, and the screen catches up and sends them again. Such a press says what
  that screen saw, and for a row's act whether a group covers the row and whether the press leaves it reading as it
  reads, from what that screen holds. A row's undo is sent from one behind a group act, or behind another
  person's decision made over the sender's on that row. Behind an undo on the row the seed sends none; a test of its
  own in that file sends it, and the undo is refused `UndoneSince` and taken once the screen has the undo. A
  group's undo from such a screen is refused `ReviewMovedOn`, and taken once the screen has every change. Its
  tallies say how often the seed reached each case, a covered row's "no change" (`asItReads`) and a group taken
  back behind a later row act on its rows included.
- `bun run --cwd packages/catalog/domain mutants:sample`: a few of the model's mutants. A mutant is one change to a
  `decide` (a check removed, an event's field given a wrong value, an act made to record nothing), which a proof or a
  story must notice; `packages/catalog/domain/mutants/README.md` has them all, what each class means and what they
  cost. All of them run every night, each judged on its recorded evidence first: all but the slowest in parts, and that
  one (`group-groupdecided-patch`) alone in a job of its own.
- `bun run --cwd packages/usage/domain mutants:sample`: nine of the usage model's 41 mutants. Three additions check the first call
  after a day closes. Carrying the old count forward, starting at zero or recording tomorrow's date must
  each fail a proof or a story. [The allowance mutations](../packages/usage/domain/mutants/README.md) describe
  the full set. The nightly `usage-mutants` job runs all 41.

In CI these are seven partitions of `ci.yml`'s `model` matrix (`prove`, `verify` for every model but the access one, `verify-access` for that, `fold`, `fold-second`, `mutants`, `mutants-catalog`), allocated by `The plan of this run` only when a pull request's change reaches them (and skipped with no runner on documents-only or unrelated pull requests), after `plan` passes its first-stage laws. Each replays turbo's results from the shared cache on pull requests and pushes to `main`; every night at 03:17 UTC `ci.yml`'s forced nightly run on `main` forces all seven as the backstop for pull-request skips (and a red night blocks merges at `bun run beep pr merge`). A second night (`.github/workflows/proofs-nightly.yml`) runs what that one does not: every mutant, and `explore` (`bun run --cwd packages/catalog/domain explore`), which searches the rules over every import, row and group at once again in two halves, each a job: at three commands deep (`test/Catalog.explore.test.ts`), and on 5,000 walks (`test/CatalogWalks.explore.test.ts`), from a seed taken from the day (or the number typed in the dispatch's `night` input, which also picks the turns of the mutants run with every file, so runs on one day differ) and printed, so a failing night is run again with `EXPLORE_SEED=<that number>`. A rule a walk breaks fails it with the sequence as a story's steps, to paste into a story file as the regression (its `new X(...)` written `X.make(...)`). It is still a search: more short orderings each night, never a proof, and no deeper than three commands for an act a random input rarely gets accepted (a walk here is five commands on average). It is never replayed. `bun run beep check proofs --nightly` runs the models' tasks of both nights by hand (the proofs, Verify's search, the fold, the walks and every mutant), with `--force`, so it replays nothing either, with two differences. By hand turbo starts them all at once on the one machine, so the first mutants share it with the proofs, Verify's search, the fold and the walks; the nights give each runners of its own. And by hand every mutant runs in the one task, two at a time, and `group-groupdecided-patch` shares the machine with another mutant, where the nightly runs it alone. It took 1,544 s on the workstation; on a slower machine run it as the nightly does (`packages/catalog/domain/mutants/README.md`). `bun run beep check run --tier ci` is `check:full` without them and without the slow tests, for CI's check. In `ci.yml` the required check "Proofs and search of the model" waits for `plan` and `model`, passes a `model` job skipped by the plan, and fails if `plan` failed or any planned model partition failed or never reported.

## Three rules to break

Each is one line. Make the edit, run the command, read what it prints, and put the file back with
`git checkout packages/catalog/domain/src`.

### 1. Nothing is confirmed that was not on screen

A confirm names the last change its sender's screen received, and is refused when the import has moved on
(`AConfirmNamesEveryChange`). In `packages/catalog/domain/src/Import/commands/ConfirmImport.command.ts`, in its
`decide`, delete this line:

```ts
if (cmd.seen !== s.changes) return yield* ReviewMovedOn.make({ last: s.changes })
```

```bash
bun run --cwd packages/catalog/domain prove test/Import.prove.test.ts
```

In about three seconds:

```text
 FAIL  |prove| test/Import.prove.test.ts > Import > each of its commands keeps every rule, for every state and every input
AssertionError: Import: 4 invariants, 23 transitions, 7 commands
✗ AConfirmNamesEveryChange
    ✓ proved for StageImport, MatchColumn, RecordSuggestion, TakeBackImport, ReopenImport, RemoveImport
    ✗ ConfirmImport: violated
        state         { status: "Open", organizationId: "", rows: 0, confirms: 0, matching: 0, columns: "", changes: 1, confirmedAt: 0, inForce: 0, replaced: 0, standing: 0, lastGroup: 0, topGroup: 0, suggestions: 0 }
        command       ConfirmImport { importId: "A", seen: 0, planAt: 1, shown: "", plan: "", created: 0, updated: 0, already: 0, notImported: 0 }
        CurrentActor  { organizationId: "", memberId: "", role: "editor" }
        now           1970-01-01T00:00:00.000Z
        events        ImportConfirmed { change: 2, created: 0, updated: 0, already: 0, notImported: 0, by: "" }
        after         { status: "Imported", organizationId: "", rows: 0, confirms: 1, matching: 0, columns: "", changes: 2, confirmedAt: 2, inForce: 0, replaced: 0, standing: 1, lastGroup: 0, topGroup: 0, created: 0, updated: 0, already: 0, notImported: 0 }

- Expected
+ Received

- []
+ [
+   "violated  AConfirmNamesEveryChange  ConfirmImport",
+ ]
```

The command says its screen received change 0 (`seen: 0`); the import's last change was 1 (`changes: 1`); the confirm
was taken anyway. The other six commands still keep the rule. The numbers the solver picks can differ from one build
of the library to the next: the rule, the command and the verdict do not.

### 2. The outcomes add up to the rows in the file

A confirm states four counts, created, updated, already there and not imported, and they add up to the rows
(`OutcomesAddUpToTheRows`). In the same `decide`, change `!==` to `>` in this line, as a slip would:

```ts
if (cmd.created + cmd.updated + cmd.already + cmd.notImported !== s.rows) {
```

```bash
bun run --cwd packages/catalog/domain prove test/Import.prove.test.ts
```

```text
AssertionError: Import: 4 invariants, 23 transitions, 7 commands
✗ OutcomesAddUpToTheRows
    ✓ holds on the initial state
    ✓ proved for StageImport, MatchColumn, RecordSuggestion, TakeBackImport, ReopenImport, RemoveImport
    ✗ ConfirmImport: violated
        state         { status: "Open", organizationId: "", rows: 1, confirms: 0, matching: 0, columns: "", changes: 0, confirmedAt: 0, inForce: 0, replaced: 0, standing: 0, lastGroup: 0, topGroup: 0, suggestions: 0 }
        command       ConfirmImport { importId: "A", seen: 0, planAt: 0, shown: "", plan: "", created: 0, updated: 0, already: 0, notImported: 0 }
        CurrentActor  { organizationId: "", memberId: "", role: "editor" }
        now           1970-01-01T00:00:00.000Z
        events        ImportConfirmed { change: 1, created: 0, updated: 0, already: 0, notImported: 0, by: "" }
        after         { status: "Imported", organizationId: "", rows: 1, confirms: 1, matching: 0, columns: "", changes: 1, confirmedAt: 1, inForce: 0, replaced: 0, standing: 1, lastGroup: 0, topGroup: 0, created: 0, updated: 0, already: 0, notImported: 0 }

- Expected
+ Received

- []
+ [
+   "violated  OutcomesAddUpToTheRows  ConfirmImport",
+ ]
```

A file of one row, confirmed as nothing created, nothing updated, nothing already there and nothing left out: the
smallest import whose result would not add up.

### 3. An act on a group is taken only from a screen that has every change

An act on a group names the rows it fits, so it is taken only from a screen that has received every change of the
import (`AGroupIsMadeOnEveryChange`). This one is a decision across two instances, the import and the group. In
`packages/catalog/domain/src/Review/commands/DecideGroup.command.ts`, delete this line:

```ts
if (cmd.seen !== life.state.changes) return yield* ReviewMovedOn.make({ last: life.state.changes })
```

```bash
bun run --cwd packages/catalog/domain prove test/DecidingGroup.prove.test.ts
```

In about two seconds:

```text
AssertionError: DecideGroup: reads life (Import), group (Group); 67 rules, 40 paths
✗ AGroupIsMadeOnEveryChange: violated
    state         { life: { status: "Open", organizationId: "", rows: 0, confirms: 0, matching: 0, columns: "", changes: 0, confirmedAt: 0, inForce: 0, replaced: 0, standing: 0, lastGroup: 0, topGroup: 0, suggestions: 0 }, group: { status: "Untouched" } }
    command       DecideGroup { importId: "A", step: "B", opening: 0, seen: -1, madeOn: 0, patch: "", rows: "C", count: 1, label: "" }
    CurrentActor  { organizationId: "", memberId: "", role: "editor" }
    now           1970-01-01T00:00:00.000Z
    events        GroupDecided { importId: "A", organizationId: "", change: 1, by: "", step: "B", patch: "", rows: "C", count: 1, madeOn: 0, label: "", under: 0 }, GroupCounted { change: 1, step: "B", rows: 1, label: "", by: "", top: 1 }
    after         { life: { status: "Open", organizationId: "", rows: 0, confirms: 0, matching: 0, columns: "", changes: 1, confirmedAt: 0, inForce: 0, replaced: 0, standing: 0, lastGroup: 1, topGroup: 1, suggestions: 0 }, group: { status: "Decided", importId: "A", organizationId: "", change: 1, by: "", step: "B", patch: "", rows: "C", count: 1, madeOn: 0, label: "", undoneAt: 0, under: 0 } }

- Expected
+ Received

- []
+ [
+   "violated  AGroupIsMadeOnEveryChange",
+ ]
```

The screen had seen up to change -1, the import was at 0, and the group was recorded on both instances.

## Reading what it prints

- **`violated`** comes with the state before, the command, who was asking, the events recorded and the state after.
  The solver found them, and the real code was then run on them and broke the rule.
- **The state can be one no sequence of commands reaches** (`seen: -1`, an empty organization). A proof starts from
  any state the schema and the invariants allow, which is why "no count is negative" is said by the state's schema
  (`S.Natural`): the solver starts only from states the schema allows, and "The state stays in its schema" proves
  that each command leaves one ("A check on a field of the state", below).
- **`not proved`** means the solver found inputs, and the real code kept the rule on them or refused them. It is not a
  pass: the test fails on it by name, as on `violated`.
- **A row or a group that was already decided has its counterexample under its own name.** A row's instance is
  named `importId/row` and a group's `importId/step`. Deleting the line of `UndoingGroup` that refuses to take back a
  group while a later one is in force gives `OnlyTheLastGroupInForceIsTakenBack: violated`, with the state and the
  command.
- **`checked`** is a rule over every instance at once: it held in every sequence the search ran. **`reached`** is a
  rule that a command can be taken: one sequence got there, and the report prints it.

### The policies the search leaves out

A policy the symbolic search cannot follow is left out only by name, in `allow.skipped` of
`test/Catalog.verify.test.ts`. The test asserts that exact list, so a new one fails until it is named, and this section
names each with the tests that run its route (Benjamin, 2026-11-30:
`explorations/alchemy-domain/decisions/2026-11-30-a-policy-verify-cannot-follow-is-skipped-by-name.md`). Leaving a
policy out changes no proof: every locked rule is still required proved. What is lost is that no searched sequence
runs the policy's own reaction, so its tests carry that route.

Three are left out. The search stops a policy at the first thing it cannot read, and the report says which. The night's
5,000 walks leave the same three out before they start, as a search that meets one takes all its walks again:

| Policy | Where the search stops | The tests that run its route |
| --- | --- | --- |
| `WriteOnConfirm` | It decodes the confirm's id | `ImportsTwin.test.ts` on the memory host, `Stack.slow.test.ts` on two Workers, and `ConfirmResult.slow.test.ts` for a piece run again and a run started again |
| `SuggestOnAsk` | It reads the import through its aggregate client | `SuggestionPass.api.test.ts`, with the steps that work, take a scoring call and write each run twice, and the model's `SuggestionPass.story.test.ts` |
| `SuggestionDeadline` | It encodes the pass's outcome | `SuggestionDeadline.story.test.ts` |

An answer to the aggregate read alone brings neither writer into the search. It was tried at depth 3 on 2026-12-24, with
an explorer patched to answer the state its sequence holds: `SuggestOnAsk` then stops where it starts its saga, `SuggestionPass` stops at
`DraftStore`, and `WriteOnConfirm` stops at the id as before. The library would also have to answer a model's own
ports, as it answers an external system.

#### The policies no sequence reaches

`TakeBackItemsOnTakenBack`, `MailOnConfirm`, `TellTheChannel` and `TellTheChannelWhenWritten` are not left out, but
Verify reports them idle: no sequence it runs records an event for them, so the report is no evidence for them.
`MailOnConfirm.story.test.ts` runs both of the mail's notices, and `TellTheChannel.story.test.ts` both of the
channel's: the final counts once the items are written, and the take-back. The take-back's route, from
`TakeBackImport` through `ItemsTakenBack`, is run by `test/TakeBackHosted.test.ts` on the `Catalog` as a host builds
it, on the memory host (the walk, an item changed since kept and named by its row, the reopen after it), by
`test/TakeBackItems.test.ts`, by the take-back stories, and on the app's harness by the catalog-22 case of
`apps/inventory/test/server/TakeBack.slow.test.ts`. These are tests of what each valid act does, not proofs: the sagas
and policies have no rule the prover reads. Verify still requires every locked rule, including the guards against
reopening or confirming while items are being written or taken back, to be proved.

## The lock file

`packages/catalog/domain/test/Catalog.lock.json` is written by Verify, not by hand. It keeps every rule's text. A rule
that is taken out or renamed fails `verify` by name, and so does one whose text changed, with one exception: an
aggregate's invariant is compared for what it says, so one made to allow more fails with the state that now passes,
and one that still says at least as much is locked again as written. It keeps the text of the rule only, not of a function the
rule calls: with a rule's opening moved into a helper of its file and that helper then made to answer nothing, `verify`
passed and the lock was silent (tried in the scratchpad, 2026-11-29; `scratchpad/LOG.md`, `transition-helper`). So a
transition states its whole claim where it is declared. It does not keep how a rule
stands. Shown on this model: with the line of `UndoingGroup` that refuses an undo while a later group is in force
deleted, `OnlyTheLastGroupInForceIsTakenBack` is only `checked`, nothing is left undone, the report is verified,
and the lock, whose text of the rule has not changed, is silent. So the test also gives Verify the library's list of
rules that must stay proved (`require: { proved }`, Benjamin, 2026-11-22: "Lock plus the library's proved list"):
the names the lock keeps of the kinds a proof covers, 177 of them (the Verify test states the number, so it cannot drift from this page unseen). The same deletion then fails by name:

```text
Not done
  ✗ UndoGroup.OnlyTheLastGroupInForceIsTakenBack is required to be proved, and is only checked
```

and a rule taken out fails twice, once for each:

```text
  ✗ DecideRow.AViewerChangesNoRow is required to be proved, and the model has no rule of that name
  ✗ DecideRow.AViewerChangesNoRow is locked in Catalog.lock.json, and is no longer a rule of Catalog
```

Neither runs in a proof file: `Prove.report` and `Prove.decisionReport` take no lock and no `require`. So each proof
test has a check of ours, that every rule its report names is proved. And each decision's proof has a second one the
library has no counterpart for (`missingRules`, `test/proving.ts`): a decision that records on a row or a group states
the rules about who may change it. They are asked by the event recorded, so that a rule is asked only where it can
fail: an act on a row or a group states that only its own organization changes it and that a viewer changes none,
and an undo states those two and that nobody takes back another person's ("nobody clears another person's decision"
could not fail in a decision that always leaves one there, and is not stated in it). A row and a group have no
command and so no middleware: without those rules nothing says whose act the decision records, and the lock and
`require` would take a decision without them as it is written. Whoever adds one writes them, as `CLAUDE.md` says,
and calls `missingRules` in its proof with the decision itself, as the four do: the check runs only where a proof
calls it. Which events it asks about is read from the decision's command and from the aggregates it reads (an event
recorded on an aggregate that has no command), and an event of that kind with no rules listed for it is reported
too, so nothing is typed where the check is called. It stays, named as ours (Benjamin, 2026-11-22: "Keep
it, named as ours"): "no hand-written assertions" means no hand-written list of rule names or of how each stands.

- Outside CI, a new rule is added to the file when `verify` runs: commit the file with the rule.
- In CI (`CI=true`) nothing is written, and a rule the file does not list fails.
- To change a rule on purpose, run `verify` once with `UPDATE_VERIFY_LOCK=1`, read what it says it relocked, and
  commit the file. Never set it to make a failing run pass, and never edit the file.

## Before changing the model

`docs/building.md`, "The model's blocks: what Verify reads", has the rules the code is written to: that a block is built with `.make`,
how a case is told and a state built so that the prover reads them, why a rule is one comparison, why the rules about
who may change a row or a group are stated on each decision, and the 4,096 paths past which nothing is proved. The
library itself is pinned to one commit and kept as files (`vendor/alchemy/`), with the repository's patches to it
applied at every install (`packages/patches`, [Patching a dependency](patches.md)).

### A check on a field of the state

What a state's schema says of a field is proved or not by the kind of check, seen on a small aggregate on 2026-11-23:

- **A length or a bound** (`isMinLength`, `isMaxLength`, `isBetween`, `isGreaterThanOrEqualTo`, `isInt`,
  `isMultipleOf`) is read. It is assumed of the state a command starts from and **proved** of the state the command
  leaves: the prover's own rule "The state stays in its schema" comes back violated, with the command that does it,
  when a `decide` can write a value the check refuses. So such a check on the state is a rule like any other, not an
  assumption. The import's counts (`rows`, `inForce`, `created` and the rest: `S.Natural`) and a group's count (at
  least one) are held this way and have no invariant of their own: a rule that only restates a bound of the schema is
  the same proof under a second name.
- **A pattern** (`isPattern`) and a filter written by hand are not read, with or without the repository's patches.
  On a field of the state it proves nothing ("the prover does not read that check, so it is not proved kept"), and it
  costs the other rules too: the solver may start from a state the pattern refuses, and every rule of that command
  then comes back "not proved: the solver's state is not one the state's schema allows". A pattern stays off the
  model's state and off what its commands take until the prover reads regular expressions.

## CI relevance and root settings

`bun run beep ci relevance` reports, over a window of merged pull requests (`--since`, `--until`, or `--local` for the
workstation's own check records without calling GitHub), how many billed job-minutes and local task-minutes were spent
in jobs, tasks, forced runs, or wide inputs that each change could not fail (`goals/check-relevance`). Tasks listed by
name as reading the whole tree (`WholeTreeLaw`) count as reached and are shown in their own column; unmapped root files
outside workspaces (`unmappedRootFiles`) still run everything and are named in both the pull request notes and the
summary report. A task without a script, such as `transit`, is missing from turbo's summary; the report reads it from
the checkout's workspaces and `turbo.json` files, as the plan does. A second share follows the first. It counts a job's
time outside its tasks (its runner's setup, the install) as irrelevant only when none of its tasks was relevant. The
10% line is read on the first.

Tracked root files outside workspaces that are not install-wide (`package.json`, `tsconfig.base.json`, `turbo.json`,
`.bun-version`, `.tool-versions`, `bunfig.toml`), `bun.lock`, or root documentation (`*.md`) live in `rootSettings` in
`packages/tooling/tool/cli/src/commands/Check/CheckProfile.schema.ts` with their `TaskKind`s (`Lint`, `Format`,
`Types`, `Test`, `Build`, `Proof`, `Laws`, `Fallow`, `Preview`). Pull requests, merge groups (`GROUP_BASE`), and
merge-queue pushes onto `main` (`QUEUE_PUSH == 'true'`) select partitions and tasks by `rootSettings` and declared
`turbo.json` task inputs and `dependsOn` closures (`TaskInputs.schema.ts`), leaving out unreached tests, builds,
proofs, journeys, and deploys: for example, a change to `.oxlintrc.json` runs package `lint` across workspaces and the
root laws (every part but `laws-companions`) and the CLI's third set of tests, which reads it, with no other test,
`build`, proof, Fallow, or preview job, while a workspace test change skips `build` (`!test/**` on `transit`) and
unreached downstream packages. A change to a workspace's `turbo.json` runs every job so a pull request cannot narrow its
own declared task inputs.

On a pull request, the CI plan skips the saved-caller tests only when it can rule out a change to the app or its
dependencies. `beep check verification` skips root settings that reach no type check, test, build or proof unless a
case lists the file as an input. The merge queue runs both caller suites and checks every enrolled domain, unless the
group changed documents alone: then its plan job runs the laws a document can break and nothing else starts, and `main`
does the same after the merge ([decision](../explorations/check-selection/decisions/2026-12-29-the-queue-and-main-do-the-short-check-for-documents.md)).

`bun run beep ci relevance-weekly` makes the 7-day relevance report in steps during each `03:17 UTC` nightly run of
`.github/workflows/ci.yml` (`relevance` job, one runner after another, `actions/cache` between them). The first step
lists the window for all of them. Each reads what is left into `~/.cache/beep/ci-census` and
`~/.cache/beep/ci-relevance`, keeps each run as its read ends, and stops at `--within 180` seconds or at half of the
GitHub calls that remained when it started. The step that finds every run read prints the report. On Mondays UTC (or when
dispatched with `rehearse_relevance=true`, or passed `--emit` / `--rehearse`) it also evaluates the window against the
10% irrelevant share and 5-minute documents median lines and opens or comments on the advisory `ci-relevance` issue,
once a run, naming the offending causes, jobs, and tasks.

The job `Weekly CI relevance` is green only when the report was printed. On a night that did not finish it, that job is
skipped, `Weekly CI relevance is UNFINISHED` runs beside it and puts an error on the run, and the summary of each
reading step that ended by itself says how far it came. Neither blocks merges: the merge gate reads every job of the
night, so none of these jobs ends red.
