# Mutants of the review's model

What the proofs and the stories of the review are worth is measured by breaking the model on purpose and seeing
whether anything notices. A **mutant** is one change to the model's source, made in a copy of the package:

- **check**: one check of a `decide` removed (`if (!ImportState.guards.Open(s)) return yield* NotOpen.make({})` goes), 176 of them;
- **field**: one field of an event or a refusal given a wrong value (`by: actor.memberId` becomes
  `by: actor.organizationId`), 164;
- **nothing**: an accepted act made to record nothing (`return []` before the events), 25.

They cover the import's eight commands (`src/Import/commands/<Tag>.command.ts`, each with its `decide`), the item's
four (`src/Item/commands/<Tag>.command.ts`, against `test/Item.prove.test.ts`) and the four decisions
(`src/Review/{DecideRow,UndoRowStep,DecideGroup,UndoGroup}.command.ts`, each with its decision's `decide`; six name
a helper of a row's state in `src/Row/Row.state.ts`). A check that every `decide` opens with lives once, in
`src/Import/Import.rejection.ts` (`requireOwnedImport`, `requireOpenImport`, `openImport`, `openSeenImport`),
`src/Review/Review.rejection.ts` (`requireRowOfImport`, `openRowReview`) or `src/Item/Item.rejection.ts`
(`requireItemEditor`, `openItem`); its mutant is written there once for each
command that opens through it, under that command's key and proof. A change that moves code a mutant names moves the
mutant with it: every run applies every mutant of the file to the package's text, the sample on each pull request
(`mutants:sample`) included, and one that no longer applies fails the run unrun (on 2026-11-30, 26 did, and only the
night's run of every mutant applied them). Each runs against its proof
(`test/Import.prove.test.ts` or the decision's `test/*.prove.test.ts`) and the story files `mutants.json` names in
`stories` (today seven: the Review, Group, Item, Upload and SuggestionDeadline stories and the two Api tests,
`test/CatalogApi.api.test.ts`, which sends every command through `Session` as nobody, a viewer and a member of another
organization, and `test/CatalogApis.api.test.ts`). Each runs with every mutant and with the sample, so a story file
added there adds its own time to each. A failing test of any of them is a story in what follows. The result is one
of these classes:

| Class | What failed | What it means |
| --- | --- | --- |
| `rule` | the proof, with a rule violated | the solver found a state and a command on which the changed code breaks a rule: the rule notices the change |
| `proof` | the proof, with no rule violated, or its set-up | a number the proof test states moved (its count of paths, "some state lets it record"), or the prover did not finish with a rule ("not decided": its time or work limit, or too many paths), could not read the changed code ("not read", "read wrongly"), did not confirm what it found ("not proved"), or marked a rule only because its command may leave the schema: the change is seen, and no rule is shown to forbid it |
| `story` | only a story, or the set-up of a story file | an example shows the change is wrong, but no rule says so: the next change of the same kind may pass both |
| `neither` | nothing | the change goes unnoticed: a gap, to be closed by a rule or a story |
| `timeout` | nothing but a test or a set-up that ran out of time | nothing is known: no rule and no story held it |
| `error` | a file did not load, or failed outside its tests and their set-up, or no result | nothing is known |

A test that ran out of time has noticed nothing, in the proof file or in a story file: the runner counts it apart,
writes it in the note, and never lets it make a class. So a mutant whose proof only timed out is not `rule`, and one
whose only failing story timed out is not `story`; a mutant with nothing else is `timeout`, and fails the run.

A set-up is a file's or a describe block's `beforeAll`, where `layer(...)` builds what its tests need. When it fails,
vitest skips the tests under it and none of them fails. The file still noticed the change, so a run counts the
set-up as it counts a test of that file and names it (``People: the set-up of "adding" failed``). In the proof's file it
is never a rule. The error is read from vitest's JUnit report (`junit.xml` in a copy kept with `--keep`), as its JSON
report leaves it out.

An earlier trial of this model ran 148 of these changes and found 111 held by a rule, 37 by a story only and 0 by
neither. Each mutant in `mutants.json` keeps what was found for it (`expect`, the rules seen to break in
`trialRules`, the stories in `trialStories`). A run compares with that by name, not by class alone: a mutant kept as
`rule` is `same` only when the proof still gives every rule in its `trialRules` as violated, and is `weaker` when one
of them is no longer violated, or when none is and the proof failed for another reason. It is `undecided`, not
`weaker`, when the prover gave no full answer for any of the rules no longer violated: each is "not decided" for
every command it fails for. The run still fails, since whether the rule notices the change is then unknown; what is
printed names the commands the rule is proved for, as the one that broke it before may be among them. One "not
proved", "read wrongly", "not read" or proved for every command among them makes it `weaker`. A mutant kept as
`story` is `same` while a story fails, whatever the proof's numbers do, and `weaker` when none does.

Six were added since, all in `Deciding`, when its `decide` came to ask `covered` once and make each side's checks
there: the three refusals on the covered side (`row-saw-covered`, `row-nolonger-covered`, `row-madeon-covered`), the
"no change" of a row that holds nothing (`row-same-untouched`), the covered "no change" removed (`row-covered`), and
the covered "no change" answered before the checks of what the sender saw (`row-covered-early`). Each keeps what its
first run found: a rule for five, and for `row-covered-early` a story only (the press from a screen that is behind,
in `test/Group.story.test.ts`). No rule can hold that one: a rule is checked only on a path that records, and an act
answered "no change" records nothing.

Five more came with the press held when its screen is behind a group (2026-11-22: "Hold it when behind"), each kept
as held by a story, for the same reason (the four on the uncovered side also change the proof's count of paths, which
a run prints as an improvement; no rule notices them): the uncovered "no change" of a press whose sender has not seen what the row
holds, removed (`row-same-unseen`, and `row-same-untouched-unseen` on a row with no decision) or answered whether or
not a group was made since (`row-same-behind`, `row-same-untouched-behind`), and the covered "no change" answered
before the check of the matching (`row-covered-before-matching`).

Six more came with the cases settled by that rule: the same text on a newer matching answered "no change"
(`row-same-matching`, and `row-same-unseen-matching` from a screen that has not seen the row's decision), the refusal
that says what the sender saw was taken back, removed (`row-putback`, `row-putback-covered`), the covered press sent
twice no longer known (`row-resend-covered`), and a row's undo taken from under a later group (`undo-covered`). A rule
holds the last. The others are kept as held by their stories, the first included: with the same text on a newer
matching answered "no change", the proof names two rules as not proved, but that is the prover's reading of the
changed comparison, not a rule that forbids the answer (an act answered "no change" records nothing, and a rule is
checked only where something is recorded). What holds it is the story of the same decision made again on a newer
matching.

Four more came with the undo sent twice (2026-11-22): the answer to a second sending removed (`undo-resend`, kept as
held by its story: an act answered with nothing recorded has no rule), and the three fields of `StepUndone` by which a
row knows the undo it took, each given a wrong value (`undo-stepundone-undo`, `undo-stepundone-step`,
`undo-stepundone-by`), each held by its own rule.

Ten more came with a second review the same day. Held by a rule: the check that a press has the row's last undo
(`row-undone`), a row's undo made on an older matching (`undo-madeon`), and the import's half of "this row, this
group, is of the import the undo names", which had no rule and no mutant of its own (`undo-rowowner-import`,
`gundo-groupowner-import`). Held by a story, since each answers a press with nothing recorded: the covered press
sent twice known with one of its three conditions gone (`row-resend-covered-step`, `row-resend-covered-by`,
`row-resend-covered-text`), and the same press sent again after a match no longer known, or known without its step
or its sender (`row-resend-matched`, `row-resend-matched-step`, `row-resend-matched-by`). And `undo-history`, kept
until then as noticed only by the proof's count of paths, is held by a rule now: an undo stops where the history
was let go.

Five more came when an undo's copy was answered as the first time after a group act or a reopening landed between
the two sendings, each held by a story: the answer removed in each of those two refusals (`undo-resend-grouped`,
`undo-resend-reopened`), and the test of "the row took this very undo" with one of its three conditions gone
(`undo-resend-step`, `undo-resend-by`, `undo-resend-change`).

One was moved from a rule to a story when "held by a rule" came to mean a rule violated: `takeback-imported` (the
check that an import is imported, or open, before a take-back). Without it the prover cannot read the take-back at
all and gives every rule of the import as "not read", which is no rule noticing. Its stories hold it.

Thirty-seven more came, and fourteen were written again, when the import's commands and the four decisions came to
ask the person's role first, then answer an import of another organization, or one never staged, as not found before
any check of its state (2026-11-27: the role before the organization, as today's handlers do; another organization's
id staged again answered with today's not-found sentence). Written again against the code as it is, each keeping its
key: the role's check in each command and decision (`stage-viewer` and the ten `*-permitted`, which until then
removed one check of the organization and the role together), and the check that a row or a group is of the import
the act names (`row-rowowner`, `undo-rowowner`, `gundo-groupowner`), which answers not found now. New: the not-found
check removed in each of the seven commands and the four decisions (`*-notfound`); in `StageImport` the part of it that
asks whether the import is another organization's (`stage-otherorg`: without it a second staging by the same
organization is answered not found, not `AlreadyStaged`); the `required` of every `NotPermitted`
(`*-notpermitted-required`, `"editor"` made `"admin"`) and the `reason` of every `ImportNotFound`
(`*-importnotfound-reason`, and `row-rowowner-…`, `undo-rowowner-…`, `gundo-groupowner-…` for the owners' checks),
each given a wrong value. Each keeps what its first run found. That first run of every mutant, 229, did not pass:
it exited 1, with 12 mutants `weaker` than they were recorded, and 52 mutants' expectations were recorded again
from what it found, then run on their own, all 52 as recorded. The 229 as
recorded now were then run together, once, on 2026-11-27 (`--all --jobs 6`, load average 10 to 21, 3,429 s of wall
time, `row-open` the longest at 2,026 s): exit 0, every one as recorded, 136 held by a rule, 38 by the proof with no
rule, 55 by a story only, none by neither, none out of time. The not-found check is held by
`OnlyItsOwnOrganizationChangesAnImport` in six commands and in the four decisions (the decisions' own
`OnlyItsOwnOrganizationChanges…` too); in `StageImport` by the stories only (`stage-notfound`: without it the import is
refused `AlreadyStaged`, which records nothing, so no rule can tell the two answers apart). The role's check is held by
`AViewerChangesNothing`, and in the decisions by their `AViewerChangesNo…` as well; `stage-otherorg`, every `required`
and every `reason` by the stories. `stage-staged` was kept again with four rules, not six: with another organization's
import answered not found first, a second staging that `AlreadyStaged` no longer refuses is the same organization's,
and `AnImportNeverChangesOrganization` and `OnlyItsOwnOrganizationChangesAnImport` have nothing to notice.

Forty-three more came with the item (2026-11-29, target `item`, each key starting `item-`): in each of its four
commands the role's check, the two checks of whose the item is (the organization the command names, and the one the
item holds), the check that it is stored or, for a create, that it is not, and the check of the version; every field
of its four events and of `ChangedSince`; and each command made to record nothing. A restore and a removal of an item
that is not stored are accepted and record nothing (Benjamin, 2026-11-29, "Accept, reply Kept"), so their two
mutants, `item-restore-stored` and `item-remove-stored`, make them record instead of taking a refusal out. Run
together (`--only`, six at a time, 56 s of wall time at a load near 100), all as recorded: 25 held by a rule, 5 by the
proof with no rule and a story (the four that record nothing, by "is never accepted"; `item-replace-stored` by the
proof's count of paths and the story of a removed item), 13 by a story only. A version's check removed breaks its
command's rule by name (`item-replace-version`, `item-restore-version`, `item-remove-version`), and a restore or a
removal that records on an item not stored breaks `OnlyACreateRecordsOnAnItemNotStored`. The other 229 were not run
again with the item's story file added to `stories`.

Fifteen more came with the walk of a take-back's items (catalog-22, 2026-11-30): `MarkItemsTakenBack`'s three checks
(a take-back not the import's last, a walk already recorded, more kept than the file has rows), each field of
`ItemsTakenBack`, the command made to record nothing, the walk's mark and count in force in `ItemsTakenBack`'s
`evolve`, and the take-back's own new fields (`since` on `ImportTakenBack`, `tookBackAt` in its `evolve`). Run
together (`--only`), all as recorded: 10 held by a rule (`AWalkIsRecordedOnceForTheLastTakeBack`,
`AWalkSaysWhatItDid`, `NoMoreInForceThanRows`, `EveryEventSaysWhose`, `WhatIsInForceThenIsWhatWasKept`), 1 by the
proof with no rule (`markback-nothing`, "is never accepted") and 4 by a story only (the kept rows, `since`,
`tookBackAt` and the walk's mark in `evolve`). The check that a removed import records nothing has no mutant: with it
removed a removed import still records nothing, since it holds no take-back to name, so the change is not one any
test could notice; it is there for the type of the state.

Two more came with the wait for that walk (Benjamin, 2026-11-30, "an import being taken back cannot be reopened or
confirmed"): the `StillBeingTakenBack` check taken out of `ReopenImport` (`reopen-still-taken-back`) and out of
`ConfirmImport` (`confirm-still-taken-back`). Run together (`--only`), both as recorded: held by the rule
`NothingReopensOrConfirmsWhileItemsAreTakenBack`, each naming its own command.

The Remove guard has its own mutant, `remove-still-taken-back`. Dropping that check permits removal with no
items in force before the walk finishes. The expected rule is `OnlyAnImportWithNothingInForceIsRemoved`.
In hosted run [51530591637](https://github.com/beep-effect/inventory-import/actions/runs/51530591637/job/159257195459),
`Import.prove.test.ts` verified 54 paths for Remove (up from 50), 94 for Confirm and 58 for Reopen.
Confirm and Remove share `openSeenAfterTakeBack`. Each mutant
replaces only its command's call with `openSeenImport`, preserving the stale-press check and the other command's
wait for the walk.

Eighteen more came with the upload (2026-12-15, target `upload`, against `test/Upload.prove.test.ts`, and three
of them in `StageImport`), and `StageImport`'s eleven were written again (target `StageImport`, against
`test/Staging.prove.test.ts`) when staging became a decision over the upload and the import. In the upload's three
commands: the viewer check and the "already begun" check of `BeginUpload`, its act made to record nothing and each
field of `UploadBegun`; the viewer check, the "not on its way" check and the starter check of `DiscardUpload`, its
act made to record nothing and the field of `UploadDiscarded`; `ExpireUpload` made to end an upload that has ended,
to record nothing, and the field of `UploadExpired`. In `StageImport`: the check that an upload is on its way, the
check that it is the sender's, and the field of `UploadFinished`. All twenty-nine are kept as held by a story
(`test/Upload.story.test.ts`, now among the story files): none has been run, so what a rule of the upload or of the
decision notices of them is not known, and the first night's run of every mutant says it. Two checks have no mutant,
because removing either alone changes no answer: the organization check of `DiscardUpload` and of `StageImport`
(a member of another organization is not the starter, so the starter check refuses the same way).

Six more came with the close of the upload and the suggestions' actor, none of them run yet, so each is kept as held
by a story. In `StageImport`, the staging made to record only one of its two events: the upload's finish without the
import's staging (`stage-only-finished`) and the staging without the finish (`stage-only-staged`). In
`UploadDeadline`, the schedule taken out (`deadline-none`) and the deadline left with no name of its own
(`deadline-unnamed`), against the story that arms the deadline twice in one run for one beginning and cancels its
one deadline. And `actingAs` taken out where the suggestion pass ends itself (`actor-pass-ended`) and where its
deadline is armed (`actor-deadline-armed`): with no actor the command's `decide` finds no `CurrentActor`, and the pass
never ends. `test/SuggestionDeadline.story.test.ts` joined the story files for the last, since only its stories move
the clock to a pass's deadline. The stories each of the six lists as failing are those its change is read to break,
not seen in a run; the first `--only` run of the six writes them from its report.

One more, also not run yet and kept as held by a story: a suggestion pass with no model to ask made to take a call and
ask anyway (`suggest-asks-with-no-model`, the early answer by the rules taken out of `proposeWith`). In the deadline's
story the first pass is told there is no key; with the change it asks `CallAllowance` for a call the story did not
assert, and the story fails.

Two more came with the cap on an agent's role, neither run yet, so each is kept as held by a story. `throughAgent`
made to leave the person's role as it is (`actor-agent-cap`), against the story of an editor's agent held at viewer,
and `RecordSuggestion` made to record the lowered role in place of the person's own (`suggestion-f-role`), against the
story of an admin's agent held at editor.

Fourteen more came with the withdrawal of a choice (goals/offline-import-sharing, step 4). Four are the check it adds
to the two choices it can withdraw, removed (`match-withdrawn`, `row-withdrawn`) or asked for someone other than the
sender (`match-withdrawn-by`, `row-withdrawn-by`). Ten are `WithdrawAct`'s own: the opening it shares with the import's
other commands, the step withdrawn already (`withdraw-same`), the withdrawal that records nothing
(`withdraw-nothing`) and the two fields of its event (`withdraw-f-step`, `withdraw-f-by`).

One was written again because of that check (2026-12-30): `row-open`. `DecideRow` now asks whether the choice was
withdrawn as soon as the import is known to be open, and only an open import has `withdrawn`. With the open check simply
removed, the solver still found a confirmed import that breaks the five rules, but the prover runs what it finds
through the code, the code threw on the missing `withdrawn`, and all five came back "not proved". `row-open` now takes a
confirmed or taken-back import as an open one with nothing withdrawn, and still refuses a removed one, which has no
counts to open with. The same five rules are violated, each with a case the code runs to its end. `match-open` and
`withdraw-open` keep the plain removal: they are judged on the import's whole proof, where `ConfirmImport` and
`RemoveImport` never ask for `withdrawn`, nor does a match sent without a step, and each breaks
`EveryChangeHasItsOwnNumber`. `WithdrawAct` itself stays proved under both.

## Where they run

The sample is the turbo task `mutants:sample` (`bun run --cwd packages/catalog/domain mutants:sample`), part of
`bun run check:full` and of CI's proofs job, replayed until what the mutants read changes. All of them are the task
`mutants`, which the nightly workflow runs in parts, four copies at a time (`.github/workflows/proofs-nightly.yml`,
its jobs in `fleet-proofs-nightly.yml`), with the one slow mutant, `group-groupdecided-patch`, left out of the parts and
run alone in another job (below, "What it costs"). Neither is in `bun run check` or in CI's main job.

The night judges each mutant on its **recorded evidence first** (`--judge evidence-first`). One kept as `rule` runs its
proof alone. One kept as `story` runs alone the first story file its `trialStories` name: each entry is
`<file's name>: <test's title>`, and the file's name is what counts. The unchanged copy passes those files first.
A mutant that evidence no longer holds as recorded, whatever the reason, is printed (`not held by ... alone, so every
file runs`) and judged on its proof and every story file, once the unchanged copy has passed them all in the same run.
So is a mutant whose record names no story file. Its verdict is then the one every other run gives.

What the evidence alone cannot show is a mutant that also stops another test file from loading, or that a rule has come
to hold where a story was kept (`improvement`). For those, a job of every night runs the next part of the
mutants with every file (`--turn`), here and in every other package, and prints which part it ran. It takes 55 nights to
go round this package's mutants. A night starts at 08:00 UTC, so a run GitHub starts late still takes its own night's
part. The part of a night that never ran waits for the next round. A dispatch can give a night number in place of the
day (`--night`): runs started back to back each take the next number, and so the next part.

## Commands

The runner is the repository's own command, `beep mutants <package folder>`
(`packages/tooling/tool/cli/src/commands/Mutants/`), which reads this package's `mutants.json` and nothing else of
it. From the root:

```sh
bun run beep mutants packages/catalog/domain --sample              # the nine of the sample, about 25 s
bun run beep mutants packages/catalog/domain --all --jobs 4        # every one
bun run beep mutants packages/catalog/domain --all --except group-groupdecided-patch   # all but the ones named
bun run beep mutants packages/catalog/domain --all --judge evidence-first --shard 2/13   # one part, as the night runs it
bun run beep mutants packages/catalog/domain --all --turn 7/55         # a night's part again, with every file
bun run beep mutants packages/catalog/domain --only confirm-sum,group-madeon
bun run beep mutants packages/catalog/domain --list                # every mutant, and nothing run
```

From this package's folder the same is `beep-cli mutants . --sample`, which is what its `mutants:sample` and
`mutants` scripts run (`--all`, two at a time unless `--jobs` follows).

Flags: `--jobs N` (copies at once, the unchanged ones first, default 2), `--keep` (keep each copy, with its `result.json` and `vitest.log`),
`--no-baseline`, `--nice N` (default 10), `--timeout S` (seconds before a run is stopped, default 3600),
`--except key1,key2` (leave these out; a run left with nothing fails), `--proof-limit S` (seconds a proof test may
take, set in each copy only; it must be below `--timeout`, since a run stopped from outside leaves no result to read),
`--judge every-file|evidence-first|compare` (what a mutant is judged on, `every-file` unless given; `compare` judges
each both ways, prints each verdict that differs and fails on any; `--sample` refuses all but `every-file`),
`--shard i/n` (one part: every nth mutant, or one dealt by weight under the other two ways of judging) and `--turn n`
(the night's part of `n`, dealt by weight; `i/n` for one by name), with `--night N` to count that part from a number
in place of tonight's.
Exactly one of `--all`, `--sample`, `--only` and `--list`. It needs `bun install` to have run (it uses the
repository's `node_modules/vitest`) and `node` on the path.

What a run does: every chosen mutant is first checked to apply to the package's text, and one kept as held by a
rule to record each of its rules as violated (a `trialRules` entry on any other standing is refused: the prover giving
up holds nothing); then, for each proof file the chosen mutants use, the unchanged copy is run once (`baseline`; when
it fails the run stops and fails, since every mutant would look held). Then each mutant: the package's `src/`,
`test/`, `package.json`, `tsconfig*.json` and `vitest.config.ts` copied to
`.scratch/mutants-packages-catalog-domain/<key>.<run>/` at the root (git ignores `.scratch/`), a folder exactly as deep
as the package, so `../../../vitest.shared.ts` and every other path that leaves the package reach the same file from
the copy, with nothing in it rewritten; the change made, and vitest run in the copy on the proof and the story files
with its JSON reporter. The copy is removed when its run ends, however it ends, a failure or Ctrl-C included (`--keep`
keeps it). One line a mutant (key, class, seconds, how it compares with the trial, what failed), then the counts by
target and the times. Every result goes to `.scratch/mutants-packages-catalog-domain/results.tsv`. The package's own
files are never written.

It exits 1 when a mutant is held by `neither`, when all that is known of one is a `timeout`, when one is `weaker`
or `undecided` (above), when a mutant does not apply, when a run gave no result, or when the unchanged copy does not
pass; each is printed with its change and what ran, a `weaker` one with the rules no longer named, and an `undecided`
one with the rules the prover gave no full answer for. A mutant held by a rule where a story was kept is printed as
an `improvement`, and is not a failure. The unchanged copy must pass with no test out of time, a test passed in the
proof and in each story file (skipped ones beside it are fine), and vitest ending with code 0, or nothing more is run. A file of the report counts only when its whole path in the copy is one the run
asked for: vitest also runs any file whose path holds that one, and such a file is read for nothing. (The Python runner this replaced, `run.py`, stopped with exit 2 on a baseline
that failed; the command exits 1, as every rule of the CLI does.)

On 25 December a run judged all 345 with every file and on their record. Thirteen kept until then by a story break a rule
too, and are recorded as held by it: `begin-already`, `discard-by`, and of `StageImport` `stage-viewer`, `stage-staged`,
`stage-notuploading`, `stage-upload-by`, `stage-only-finished`, `stage-only-staged` and the five fields `stage-f-*`.

## What it costs

A night's parts are dealt by the `seconds` of each mutant in `mutants.json`: what a run of its recorded evidence alone
takes on GitHub's runner with three others beside it. The mutants are put in the order of the file that judges them, so
a part needs few unchanged copies, and that line is cut in parts of equal weight. A mutant with no `seconds` is taken to
weigh 15 and runs like any other. The first values are estimates, worked out from a night that ran every file. A run
with `--judge compare` times each mutant, and `bun run beep mutants record --from <folder>` writes the times and the
stories it saw failing into the packages' `mutants.json` (`bun run format -- <files>` after it).

`group-groupdecided-patch` is the slow one there: 357 s to 606 s over five nights, beside three others and with every file.
`row-open`, the slow one of the measurements below, took 31 s there, alone.

Measured on 2026-11-22 on a 64-core workstation busy with other work (load average 18 to 40), `--nice 5`, ten at a
time: one run of all 190.

| Target | Mutants | Test time | Longest |
| --- | --- | --- | --- |
| import | 60 | 360 s | 8 s |
| DecideGroup | 24 | 64 s | 6 s |
| UndoGroup | 17 | 115 s | 10 s |
| UndoRowStep | 33 | 1,266 s | 75 s |
| DecideRow | 56 | 7,953 s | 1,544 s (`row-open`) |

- `--all --jobs 10`: 9,757 s of test time in 1,622 s of wall time (27 minutes), the baselines included. DecideRow
  is most of it: a mutant that breaks one of its rules takes the prover minutes to confirm the counterexample, and
  one that breaks none takes ten seconds. The wall time is bounded below by `row-open` alone.
- `row-open` (the check that the import is open, removed) was the slow one then: 1,544 s in that run, held by its five
  rules (1,531 s run alone). In an earlier run at a load near 100 it passed the 25 minutes its proof test then
  had, and was counted as nothing and failed, as a test out of time must be. The
  proof test's limit stays 50 minutes, below the hour a run is given. A run that
  only ran out of time still fails, as it must: nothing is known of the mutant then.
- `--sample`: about 25 s of wall time, each mutant 1 to 4 s.

The result of that one run: all 190 as recorded, none held by neither, none out of time. Held by a rule violated:
124. By the proof's own numbers or its "not decided" and "not read", with a story failing too: 38. By a story only:
28. Every mutant kept as held by a rule is held by every rule recorded for it, each given as violated.

Two mutants were added after that run, so there are 192: `undo-undone`, the check that a row's undo is made on a
screen that has the row's last undo, and `gundo-seen`, the check that a group's undo is made on a screen that has
every change, each held by its rule violated. The mutants of the two undos were run again with them, four at a
time, and all came out as recorded (the 34 of a row's undo and 17 of a group's with the first, 371 s of wall time;
the 18 of a group's undo with the second, 25 s); the other 140 were not run again.

## The sample

Nine mutants, named with their reason in `sample` in `mutants.json`: only the import's commands and the two group
decisions, whose proofs take a second or a few; DecideRow and UndoRowStep are left out, since a broken rule there
takes the prover minutes to confirm. Among them a check, a field and "records nothing", each held by a rule and by a
story only as recorded (`group-nothing` is held by its stories, and the proof's "some state lets it record" notices
it too: class `proof`).

## Adding a mutant when a check is added to a `decide`

Every check that refuses an act should have a mutant that removes it, and so should every field of a new event. Add
an object to `mutants` in `mutants.json`:

```json
{
  "key": "confirm-sum",
  "target": "import",
  "kind": "Check",
  "file": "src/Import/commands/ConfirmImport.command.ts",
  "anchors": ["Effect.fn(\"Import.ConfirmImport\")"],
  "old": "  if (cmd.created + cmd.updated + cmd.already + cmd.notImported !== s.rows) {\n    return yield* CountsDoNotAddUp.make({})\n  }\n",
  "new": "",
  "proof": "test/Import.prove.test.ts",
  "expect": "Rule",
  "trialRules": ["OutcomesAddUpToTheRows"],
  "trialStories": []
}
```

`seconds` may be left out until a run has timed it. One kept as `Story` names the story file that fails in
`trialStories`, as `Group: <the test's title>` for `test/Group.story.test.ts`, or the night runs every file for it.

- `key`: `<command>-<what>` for the import (`confirm-sum`), `<row|undo|group|gundo>-<what>` for a decision, and
  `<...>-<event>-<field>` for a field (`group-groupdecided-count`). Unique, and only letters, digits, `-` and `_`,
  since its copy's folder is named after it. `file`, `proof` and each of `stories` are paths from the package's folder
  with no `.` or `..` segment, so nothing is read or written outside a copy.
- `target`: `import`, `item`, `DecideRow`, `UndoRowStep`, `DecideGroup` or `UndoGroup`. `kind`: `Check`, `Field` or
  `Nothing`.
- `anchors`: texts found in order; the change lands after the last. For the import, the handler
  (`Effect.fn("Import.ConfirmImport")`); for a decision, its `decide` (`Effect.fn("Deciding.decide")`); for a field,
  that, then the event (`RowDecided.Event.make({`).
- `until`: where the region ends: `})` for a field of an event written over several lines, `\n` for one written on
  one line. Left out, the region runs to the end of the file, as it does for a check: a command's file holds its one
  `decide`.
- `old`, `new`: the exact text, indentation and line ends included. A removed check is its whole line or lines,
  ending with `\n`, and `new` is `""`. `old` must occur exactly once between the anchors and `until`, or the runner
  refuses the mutant.
- `proof`: the proof file of the target. Left out where no proof reads the code (a contract's schemas, a package of
  rules with no model): the mutant then runs the stories alone, only a story can hold it, and one kept as `Rule` is not
  run. `expect`: `Rule` or `Story`, what must go on holding it; `Rule` for a new
  check (a check with no rule under it is what this catches: the count of paths moving is class `proof`, and is not
  enough). `trialRules`: the rules seen to break, each of which must stay named (`"Violated <rule>"` or the bare
  name; only the name is compared). `trialStories`: the stories seen to fail.

Then run it alone (`--only <key> --keep`) and read `vitest.log` in its copy under
`.scratch/mutants-packages-catalog-domain/` if it is not what you expect (remove the copy after). When the source is
reformatted, a mutant whose `old` no longer matches is refused by name: rewrite its text from the file, never by
guessing.

## A second domain package

The runner knows nothing of this package. A domain package that wants its mutants run adds:

1. `mutants/mutants.json` beside its `src`, the three lists above: `stories` (its test files of examples, from the
   package's folder), `sample` (the keys `--sample` runs, each with its `why`) and `mutants` (each naming its own
   `file`, `proof` and `target`). The schema is `MutantsFile` in
   `packages/tooling/tool/cli/src/commands/Mutants/Mutants.schema.ts`; a file it does not decode stops the run with
   the field named.
2. In its `package.json`: `"mutants": "beep-cli mutants . --all"` and `"mutants:sample": "beep-cli mutants . --sample"`.
3. In its `turbo.json`: the tasks `mutants` and `mutants:sample`, each depending on `@inventory/patches#patches:installed`, on
   `@beep/repo-cli#transit` (the runner's own source) and on the `transit` of what its model is built on, with as
   inputs what its proofs read, every block ending Verify reads, its story files and what they import, and
   `mutants/**`. `bun run beep laws model-inputs` refuses a file the model or those tests reach that no input names:
   for these two tasks it walks from `mutants/mutants.json` and from every file it names (each story file, each
   mutant's `proof` and `file`) as well as from the model, so a story file left out of the inputs is refused by name,
   with what it imports, and so is a name in `mutants.json` that is no file of the package.
4. For the nightly, a step that runs `bunx turbo run mutants --filter=<its package name> --force`, beside the
   catalog's in `.github/workflows/proofs-nightly.yml`.

The package sits three folders or more below the root (`packages/<context>/domain`): its copies are made as deep as it
is. A rule is read as held only where a proof's failure names it as the runner reads it: the report's own lines
(`Prove.render`, as `whatBroke` in `test/proving.ts` keeps them: `✗ <rule>`, and under it
`✗ <command>: <how it stands>`), or each rule's standing and name compared as `'violated  <rule>  <command>'` (an
`expect(rules, said).toEqual([...])` of the lines a test builds with `standingOf`). A proof that fails in other words
makes its mutants `proof`, never `rule`.
