---
type: Plan
title: "Quality, plan"
description: The seven steps of the quality goal in the order to take them, what was found for each on 2026-11-25 and how, the check that closes each, and the questions that are Benjamin's.
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance. Status is one of `todo`, `doing`, `done`. The order is cheapest
first, so that the long steps start from a repository whose check passes everywhere. Each step is a branch and a pull
request of its own.

| # | Step | Size | Status |
| --- | --- | --- | --- |
| 0 | Where main stands: `bun run check:full` on `main` | minutes | done [notes](history/2026-11-29-status-notes.md) |
| 1 | The laws that read oxlint's report pass in a JetBrains terminal | an hour | done [notes](history/2026-11-29-status-notes.md) |
| 2 | Loose ends: the push rule, `docs:check`'s warnings, the explorations' README | an hour | done [notes](history/2026-11-29-status-notes.md) |
| 3 | `CLAUDE.md` under 400 lines; the two agent files name folders that exist | half a day | done [notes](history/2026-11-29-status-notes.md) |
| 4 | The prover reads a case's own `status` (a fourth patch) | a day or two | done [notes](history/2026-11-29-status-notes.md) |
| 5 | The transitions say their claim, if the prover reads a helper | a day, after an experiment | done [notes](history/2026-11-29-status-notes.md) |
| 6 | The five longest files split | several days, one file a pull request | done [notes](history/2026-11-29-status-notes.md) |
| 7 | The review a person uses runs on the model | the exploration's moves 2 on: weeks | done [notes](history/2026-12-29-the-last-two-boxes.md) |

**Current blocker:** none. Every step is done. Step 7 closed on 2026-12-29 with
[alchemy-domain-uptake](../alchemy-domain-uptake/SPEC.md), and [this page](history/2026-12-29-the-last-two-boxes.md) has
the evidence for the last two acceptance lines.

## What was done before this plan

Pull request 10, merged into `main` as `23d1a457` on 2026-11-25: the model's eight invariants over every import, row
and group say their claim through five helpers in `packages/catalog/model/src/Catalog.model.ts`, and the 0 that says
"not taken back" is read in one place, `inForce`. Verify passed on a lock written again on purpose; the old and the
new invariants answered alike on 300,000 random models, but for one case made stricter on purpose. Not run for it: the
fold, the mutants' sample, the slow tests. Step 0 runs them.

## The steps

### 0. Where main stands

`bun run check:full` on `main`, from a terminal that is not JetBrains' (or with `env -u TERMINAL_EMULATOR`). It runs
what pull request 10 did not: the fold, the mutants' sample, the slow tests and the build. A failure there is fixed
before anything else, with `/diagnosing-bugs` if it survives one fix.

### 1. The laws pass in a JetBrains terminal

**Found.** With `TERMINAL_EMULATOR` set (WebStorm's terminal sets `JetBrains-JediTerm`), oxlint writes each finding's
`filename` as `file:///<the whole path>` in its JSON report; without it, as a path from the root. Found by taking one
variable at a time out of the environment and running
`node_modules/.bin/oxlint -c .oxlintrc.fast-refresh.jsonc -f json apps/inventory/src/web/Root.tsx`: only that variable
changes the answer (oxlint 1.93.0).

`fast-refresh:check` then matches no finding against its ledger and says of every listed file that it "breaks the
rule no more: take its line off", so `bun run check` fails with nothing wrong.

**Not checked.** Two more laws read the same field: `Promises.rules.ts` (line 317) and `DeprecatedApis.rules.ts`
(line 284). `Quality/Strict.rules.ts` and `Infra/InfraSetup.rules.ts` ask for JSON too. Whether each fails the same
way was not seen: the run that would have shown it was stopped by the first failure.

**Do.** One reader of oxlint's report for every law, which gives a path from the root whatever the report holds, in
the CLI's own code; the schema that decodes the report does it (a transformation, SF-5), not each law. Do not answer
it by taking the variable out of the child's environment alone: another terminal may do the same under another name.
A test for each law feeds it a report whose file is a `file://` address.

**Done when** the first acceptance line holds.

### 2. Loose ends

- **The push rule.** Done 2026-11-25, at his word: `.claude/settings.json` moved `Bash(git push:*)` from `deny` to
  `ask`, in a commit of its own on this goal's first pull request. A push from an agent now asks him each time.
  `CLAUDE.md` says "never push unless Benjamin asks in that message": it stays.
- **`docs:check` warns** 14 times, once for every goal and exploration: "unknown status value 'done' (expected:
  draft|stable|deprecated)", and the same for `active` and `graduated`. The validator knows the format's three
  statuses; `goals/README.md` and the explorations' README give their own (`active`, `done`, `dropped`, `graduated`).
  The check passes all the same, so the warnings are noise that hides a real one. Teach the check the two folders'
  statuses, from the two READMEs, so that a status neither names is refused and these are not warned about.
- **The explorations.** `explorations/` is 53,000 lines, 66 of its 81 files in `alchemy-domain`. `erp-ontology` says
  `graduated`; the other two say `active`. Nothing is deleted without his word (below, "His to decide").

### 3. `CLAUDE.md` and the agent files

**Found.** `CLAUDE.md` is 775 lines. The row for `bun run check` in "Commands" is one cell of several hundred words;
"What fails the check" and "The model's blocks" are reference, read when a check fails and not before.
`.claude/agents/backend.md` and `frontend.md` describe a layout that is gone: `src/domain`, `src/domain/Item.ts`,
`src/server/Items.ts`, `src/web/pages/ItemsPage.tsx`, `useUpload` in `src/web/lib/upload`. The contexts under
`packages/` replaced all of it (`CLAUDE.md`, "Layout").

**Do.** Move, do not rewrite: the checks `bun run check` runs become a list in `docs/standards/` (one line a check:
its name, what it refuses, how to repair), and `CLAUDE.md` keeps one sentence and the link. The same for "What fails
the check", "Also enforced" and "The model's blocks", which already has `docs/verify.md` to live beside. Each new page
is listed in its folder's `index.md` with OKF frontmatter. Then the two agent files: every path checked with `ls`
before it is written, the recipe taken from `CLAUDE.md`, "Adding a feature".

**The one thing not to break:** a rule that moves keeps its words. Hold the old file and the new pages side by side
before the commit: every sentence of the old is in one of them.

**Done when** the fifth acceptance line holds, and a fresh agent given "add a field to an item" names the right
packages from the agent file alone.

### 4. The prover reads a case's own `status`

**Found.** On 2026-11-25 Benjamin took `status: "Open"` and its kin out of the `make` calls in `Import.aggregate.ts`
and `Group.aggregate.ts`: the constructor gives them. `bun run --cwd packages/catalog/model prove` then failed:
`StageImport`, `ConfirmImport`, `TakeBackImport`, `ReopenImport` and `RemoveImport` came back "read wrongly" with
"The state stays in its schema" failing beside them, and `AGroupIsRecorded` and "Every state stays in its schema"
came back "not proved". The prover runs no `make`: it reads the fields written in the call, so a state built without
its status has no case. The edit was rolled back. The rule "with the status written out" exists only for this.

**Do.** A fourth patch, `packages/patches/alchemy-domain/04-<name>.patch`, beside the third, which taught the prover
`.make`, `guards`, `isAnyOf` and `match`: a `make` of a case of a `S.toTaggedUnion` union is read with the tag that
case's `S.tag` gives. Start in the scratchpad (`bun run beep scratch new <name> --template verify`) with a small aggregate
that fails as above. Then the header, the test that fails without the patch and the mutant, as `docs/patches.md`
says; then the statuses come out of every `make` in the model, the proofs pass with the path counts their tests
state, and the rule leaves `CLAUDE.md`, the two aggregates' headers and `docs/verify.md`.

**Risk.** If the tag is not on the case's AST where the interpreter builds the value, the patch is larger than the
third. An hour in the scratchpad says which; if it is, stop and ask.

### 5. The transitions say their claim

**Found.** `Group` has nine transitions; seven open with `!GroupState.guards.Decided(before) || !GroupState.guards.Decided(after) ||`.
In the model's invariants that preamble went into a helper, which was free there: an invariant of the model is
searched, so Verify runs it and does not read its code. A transition is proved: the prover reads it.

**Do.** An experiment first: does the prover read a call to a function of the same file in a transition, and in a
rule of a decision? One aggregate in the scratchpad, one transition written both ways, `prove`. If it reads it:
`Group`, then `Row`, then `Import`, one commit each, the lock written again on purpose, the path counts in the proof
tests as they were or stated anew with the reason. If it does not: `bun run beep scratch drop` with the line learned, and
this step is done as "no".

### 6. The five longest files

| File | Lines | First cut to try |
| --- | --- | --- |
| `packages/catalog/model/src/Review/Review.rules.ts` | 1,575 | By what it decides: reading a row, duplicates, outcomes, totals. First, because the preview and the confirm both run it |
| `packages/catalog/host/src/ImportStore.adapter.ts` | 1,722 | By write: staging, decisions, the confirm, the take-back |
| `packages/catalog/model/src/Catalog.memory.ts` | 1,828 | One in-memory twin a port, as the ports are |
| `packages/catalog/web/src/Draft.machine.ts` | 2,152 | Its states and its transitions apart from what it sends |
| `packages/review/src/internal/ReviewGrid.tsx` | 1,984 | The grid, its cells and its keyboard apart |

The cuts are guesses from the names: none of the five was read through. Read the file before choosing its cut, and
say the cut before making it.

**Six more are past the line**, counted on 2026-11-25 with the acceptance command, and come after the five, longest
first: `packages/tooling/tool/cli/src/commands/Infra/InfraSetup.rules.ts` (1,900: longer than three of the five, and
left for later because it is the CLI's and nothing a person sees runs it), `packages/review/src/ReviewDraft.rules.ts`
(1,314), `packages/tooling/tool/cli/src/commands/Scratch/Scratch.rules.ts` (1,165),
`packages/review/src/ReviewRegion.types.ts` (1,115), `packages/tooling/tool/cli/src/commands/Release/Release.rules.ts`
(1,079) and `packages/review/src/ReviewRegion.component.tsx` (1,017). `packages/catalog/web/test/support/draftWorld.ts`
(1,590) is under `test/` and is no test file: whether it counts is part of the question below.

**Rules for each.** One file a pull request. No behaviour changes: a function moves with its JSDoc and its tests keep
passing untouched, which is the proof. The old path keeps exporting what other packages import, or every importer
moves in the same commit. A file a model's task reads goes into `packages/catalog/model/turbo.json`. A file of screens
exports components only (`fast-refresh:check`); a file's count in a ledger or a baseline moves with its lines and the
sum does not rise. After each: `check:full`, and for the last three the browser pass on a fresh database.

### 7. The review a person uses runs on the model

**Found.** `docs/verify.md`: "Nothing a person sees uses the model yet, and nothing is stored through it." The 134
proved rules are rules of code the app does not run; the fold's property is the only thing that holds the two
together, and they differ on purpose in at least two cases (a row decided over a group stays whole; a row's undo
under a later group is refused).

**Do.** Nothing is designed here. The exploration has it: [BRIEF.md](../../explorations/alchemy-domain/BRIEF.md),
"Order of moves". Move 1, the model in memory, is built and on `main`. This step is: graduate the exploration into
its own goal (`goals/README.md` and the explorations' README say how), with moves 2 on as its plan, and close this
step when that goal is `done`. The brief's order starts "after he signs and the atoms goal is merged": both are his to
confirm before move 2 opens.

**Found, 2026-11-29.** The graduation is done. The goal [alchemy-domain-uptake](../alchemy-domain-uptake/SPEC.md) was
written on 2026-11-26 with the brief's moves as its steps, and he signed the brief that day ("I've approved", the
exploration's DECISIONS, "The brief is signed"). Its move 1 and move 2 are `done`, move 3 is `doing`, moves 4 to 10
are `todo`. The atoms goal is closed: [its plan](../atoms/PLAN.md) has step 11, the kit's batch 4, at `done`, and
its SPEC says `done` (pull request 133, merged 2026-11-29). Move 2 was built before it closed, so the brief's "and the
atoms goal is merged" was not held to for move 2; nothing recorded says whether he waived it, and it holds now. This
step is closed when that goal's SPEC says `done`, and nothing in it is built from this goal.

**Closed, 2026-12-29.** That goal's SPEC says `done`, with all ten moves built. `docs/verify.md` now says that the Review
screen sends row and group decisions to the Catalog model. What the paragraph above says of moves 1 to 10 was so on
2026-11-29.

## His to decide

Each was asked through `AskUserQuestion` when its step opened, and its answer written here. None is open.

| Step | Question | What I would recommend, and why |
| --- | --- | --- |
| 2 | An exploration that ended: does it stay as it is, or go? | Stay, with its README's `status` right. Git history is the archive, and the research is what the decisions cite |

**Answered, step 2 (2026-11-29).** "Keep all": nothing is deleted, and each README's status is made right; the
agent recommended the same. Asked beside it, whether `alchemy-domain` is `graduated`: "Set to graduated", as
recommended.
**Answered, step 5 (2026-11-29).** "Leave them inline": the transitions of `Group`, `Row` and `Import` keep their
openings as written; the agent recommended the same.
| 3 | May the long tables leave `CLAUDE.md` for `docs/standards/`? | Yes. It is his standing file, so no line moves before he says so |
| 4 | If the patch is larger than the third, is it still wanted? | Ask then, with the hour's finding |
| 5 | The prover reads a helper and the lock does not: do the transitions move into helpers? (asked when found) | Leave them inline: one helper outside the lock would hold part of seven rules |
| 6 | Is 1,000 lines the line, and does a test file count? | 1,000, tests not counted: a story file is long because the stories are many |
| 7 | Is the brief signed, and is the atoms goal closed? | His alone. Signed: his words of 2026-11-26 (step 7, "Found, 2026-11-29"). The atoms goal: closed by pull request 133 on 2026-11-29 |

**Answered, step 6 (2026-11-29).** "1,000, tests not counted": a source file past 1,000 lines is split and a test
file is left; the agent recommended the same. And of `packages/catalog/web/test/support/draftWorld.ts`, which is
under `test/` and is no test: "Counts, split it last"; the agent recommended the same.

Of `packages/kernel/src/Terms.vocab.ts`, 1,112 lines and one `as const` literal of the vocabulary's terms: "Leave it
whole"; the agent recommended the same. It is the one exception to the 1,000 lines: a list of accepted text, which
the generated Turtle and the ontology-terms law name by this one path.

Of a file that one function keeps past 1,000 lines (`ImportStore.adapter.ts` is one layer of 1,584 lines): "Cut it
into parts"; the agent recommended the same. The function becomes a short one that calls a factory per section, each
in `internal/`, bodies moved by line.

## Choices made along the way

### Step 0 (2026-11-29)

`env -u TERMINAL_EMULATOR bun run check:full` on `main` at `cd64167d` passed: 130 of 130 tasks, the fold, the mutants'
sample, the slow tests and the build among them. 109 of the 130 were answered from turbo's cache, so what ran anew
there was the other 21. Nothing was left to fix.

### Step 1 (2026-11-29)

- **Three laws read oxlint's report**, not five: `fast-refresh`, `promises` and `deprecated-apis`. `quality strict`
  reads the type-checker's report (`effect-tsgo diagnostics`) and `infra setup` reads 1Password's; neither asks
  oxlint anything, and both passed with the variable set.
- **The reader is a schema with the root as its argument**: `oxlintReport(root)` in
  `packages/tooling/tool/cli/src/commands/Laws/internal/oxlintReport.ts`. A `file://` address holds the whole path,
  and a path from the root needs the root, which only the running command knows; so the schema is made for a root,
  and its `filename` is a transformation. It takes an address, an absolute path or a path from the root, and does
  not look at `TERMINAL_EMULATOR`. The three laws' own copies of the report's schema are gone.
- **Each law's test sets the variable** and runs the installed oxlint, so the law is fed the address oxlint itself
  writes. A test of the reader fails if a later oxlint stops answering to the variable, since the three would then
  be fed plain paths and prove nothing. With the transformation taken out, all five new tests fail.
- **Seen with oxlint 1.95.0** too, the version installed now; the plan found it with 1.93.0.

### Step 2 (2026-11-29)

- **The push rule** was already as the plan says: `.claude/settings.json` on `main` has `Bash(git push:*)` under
  `ask`. Nothing changed.
- **`docs:check` takes a folder's statuses from its README.** The validator is vendored unchanged and still warns;
  `Okf.rules.ts` reads its warning. In `explorations/` and `goals/` it reads the words in backticks after `status`
  in the folder's `README.md`: a status named there is not printed, one not named there fails the check with the
  file and the names, and a README that names none fails it too. `docs/` keeps the format's three statuses and the
  validator's warning. The warnings were 25 by then (4 explorations, 21 goals), not 14; `bun run beep docs check` now
  prints three lines and no warning.
- **Not done:** a status is not checked against the file's `type`. A research report with `status: done` in
  `explorations/` would be refused only because the explorations' README does not name `done`.
- **The explorations stay.** `alchemy-domain` is `graduated` in its README and in the index, which had said its brief
  awaited his word; `ideal-architecture` stays `active`, its goals being built.

### Step 3, the agent files (2026-11-29)

- **Only the layout changed.** `.claude/agents/backend.md` and `frontend.md` name the contexts' four packages and
  the app's `src/api/v1`, `src/server` and `src/web`; the recipe is `docs/building.md`, "Adding a feature: follow the
  Items example", with each step's file. Every rule on how code is written kept its words.
- **Three things the frontend file said were no longer so**, beside the paths: server data came "inside TanStack
  Query" (it is atoms: `catalogApi.query`, `optimisticWrite`, `catalogApi.ask`), the upload was `useUpload` (it is
  the upload's atoms) and `bun run lint:shadcn` was a root command (it is the app's; the root's `bun run lint` runs
  the design lint in every package with screens).
- **Every path was checked with a script**: each word in backticks that holds a `/`, in all six agent files, as a
  path from the root or from `apps/inventory/`. What it leaves unfound are parts of a path (`contract/`), a package's
  export (`/Http`) and files of the installed library.
- **The fresh agent**, given `backend.md` alone and "add a field to an item", named the contract, model and host
  files of the catalog in the recipe's order. It had to guess where the migration and the test go; the file now says.
  That second wording was not put to a fresh agent again, and `frontend.md` was put to none.

### Step 4 (2026-11-29)

- **The patch was already on `main`**, written under another goal: `packages/patches/alchemy-domain/05-a-structs-defaults.patch`
  (`ba3ac17f`; reported upstream as issue 3861, `docs/upstream-prover-struct-defaults.md`). It is the repository's
  fifth, not a fourth, and wider than this step asked: the prover reads the tag of `Schema.tag` and every constructor
  default that is a number, a text, a truth or `null`. The catalog's model writes no status in a `make` on `main` today. No
  patch was written here, and the question kept for a patch larger than the third was never asked.
- **What this step did.** The usage model still wrote its status in three `make` calls
  (`Allowance.aggregate.ts`, `CallTaken.event.ts`): they are out. Its proof, its Verify on the lock as it was, and
  its tests pass; the lock was not written again, since no rule changed. `docs/building.md`, "The model's blocks",
  still said "with the status written out": it now says the status is not written, and which defaults the prover
  reads. `CLAUDE.md` did not hold the rule any more, nor the header of `Import.aggregate.ts`.
- **Left as they are:** a state written as a plain value in a story's expectation (`Story.state(prairie, { status:
  "Fresh" })`) keeps its status. It is what the state must equal, not a `make`.
- **Checked:** `env -u TERMINAL_EMULATOR bun run check:full` on this tree, 130 of 130 tasks, 113 of them from turbo's
  cache of a run made minutes before on the same tree.

### Step 5 (2026-11-29)

- **The experiment** (`transition-helper`, dropped; its line is in `scratchpad/LOG.md`). One aggregate with a tagged
  union for its state, and one claim written five ways: its opening inline, as `Group`'s transitions have it, and
  through four helpers of the same file (a truth of the step, a type guard on the step, a function that makes the
  rule, a function given a function). Beside each a false claim through the same helper, so that a helper skipped
  and answered yes would show as a false rule proved.
- **The prover reads all four**: each true rule proved, each false one violated with the state the solver found.
- **The lock does not.** It keeps a rule's text where it is declared (`(step) => !bothRead(step) || ...`), not the
  text of what the rule calls. With the lock written and the guard helper given a condition that is never true, so
  that its rule said nothing, Verify run as CI runs it said every rule proved, nothing relocked and nothing undone.
  The same change to an opening written inline fails by the rule's name. A helper's branches are paths too: that run
  read 3 paths through the commands where it had read 2.
- **Answered: "Leave them inline"**, as the agent recommended. Asked with three other ways: helpers with a proof of
  a false claim through each, helpers with no guard, and teaching the lock to follow a call first. `Group`, `Row`
  and `Import` are unchanged, the lock was not written again, and this step is done as "no". The reason is not the
  one the plan foresaw: the prover does read a helper.
- **Not tried:** a rule of a decision's own `transitions`; a helper imported from another file.
- **Already so on `main`:** the model's invariants call `inForce` and the five helpers of `Catalog.model.ts`, and the
  lock keeps those calls by name in the same way. Nothing was changed there.

### Step 6 (from 2026-11-29)

**The files, counted on 2026-11-29** with the acceptance command; several were renamed since the plan was written
(`Draft.machine.ts` is `Draft.state.ts`, `InfraSetup.rules.ts` is `InfraSetup.task.ts`, `ReviewRegion.types.ts` is
`ReviewRegion.schema.ts`), and most grew. Thirteen source files past 1,000 lines, and the support file he counted:

| File | Lines | Status |
| --- | --- | --- |
| `packages/catalog/model/src/Review/Review.rules.ts` | 1,540 | done [notes](history/2026-11-29-status-notes.md) |
| `packages/catalog/host/src/ImportStore.adapter.ts` | 1,781 | done [notes](history/2026-11-29-status-notes.md) |
| `packages/catalog/model/src/Catalog.memory.ts` | 1,950 | done [notes](history/2026-11-29-status-notes.md) |
| `packages/catalog/web/src/Draft.state.ts` | 2,257 | done [notes](history/2026-11-29-status-notes.md) |
| `packages/review/src/internal/ReviewGrid.tsx` | 2,167 | done [notes](history/2026-11-29-status-notes.md) |
| `packages/tooling/tool/cli/src/commands/Infra/InfraSetup.task.ts` | 1,958 | done [notes](history/2026-11-29-status-notes.md) |
| `packages/review/src/ReviewDraft.rules.ts` | 1,706 | done [notes](history/2026-11-29-status-notes.md) |
| `packages/review/src/ReviewRegion.schema.ts` | 1,330 | done [notes](history/2026-11-29-status-notes.md) |
| `packages/tooling/tool/cli/src/commands/Scratch/Scratch.task.ts` | 1,165 | done [notes](history/2026-11-29-status-notes.md) |
| `packages/kernel/src/Terms.vocab.ts` | 1,112 | dropped [notes](history/2026-11-29-status-notes.md) |
| `packages/review/src/ReviewRegion.component.tsx` | 1,084 | done [notes](history/2026-11-29-status-notes.md) |
| `packages/tooling/tool/cli/src/commands/Release/Release.task.ts` | 1,079 | done [notes](history/2026-11-29-status-notes.md) |
| `packages/review/src/ReviewRegion.atoms.ts` | 1,069 | done [notes](history/2026-11-29-status-notes.md) |
| `packages/catalog/web/test/support/draftWorld.ts` | 1,880 | done [notes](history/2026-11-29-status-notes.md) |

**`Review.rules.ts`.**

- **The cut.** The file keeps what a review is and gives back: its shapes (`Proposal`, `Problem`, `ReviewedRow`,
  `Review`), `review`, `recheckRow` and the carrying of decisions. Three parts moved to `Review/internal/`, the
  package's own: `context.ts` (the rows of the file as items and what every rule reads, 150 lines), `proposals.ts`
  (what is proposed for a cell, 381) and `faults.ts` (the one check of a cell, 216). Not the plan's guess (reading a
  row, duplicates, outcomes, totals): duplicates, outcomes and totals are all inside `review` itself, one function
  of 238 lines, and cutting a function is a change to it.
- **No importer changed and no test.** Every name another file imports stayed in `Review.rules.ts`. The three new
  files take the shapes they need from it as types only, as `packages/catalog/web/src/internal/` does of
  `Draft.state.ts`; nothing of theirs is exported from the package.
- **Moved by line, not retyped.** A script moved each declaration with the comment above it; the old file and the
  four new ones were then compared line for line. What differs: the imports, each new file's two-line header,
  `export` on the six names `Review.rules.ts` now imports, lines the formatter wrapped again, and one thing more.
- **The one thing more.** `fault` and `proposeFor` take three arguments and are now exported, and the type-check
  refuses an exported function of several arguments with no pipeable form. Each is wrapped in `dual(3, ...)` with
  both signatures; its body is unchanged and it is still called as before.
- **Checked:** `env -u TERMINAL_EMULATOR bun run check:full`, 130 of 130 (86 from turbo's cache), with no test file
  changed. **Not seen on screen:** `items_messy.csv` was not put through Confirm in a browser.

**`packages/review/src/internal/ReviewGrid.tsx`** (2,198 lines on `main` at `8a925f39`, by `wc -l`).

- **The cut.** Not the plan's guess (the grid, its cells and its keyboard): the file holds no keyboard, which is in
  `ReviewRegion.atoms.ts`. Read through, it is five things, and each became a file of `internal/`, the package's own:
  `ReviewGrid.tsx` keeps `MatchSelect` and the table's draw (319 lines); `ReviewGrid.atoms.ts` takes the grid's atoms
  and virtual list: `reasonColumn`, the lines' heights, the kinds of line and `lineMatch`, `Sign`, `Grid`, `makeGrid`,
  `gridAtom` and `GridScope` (558); `GridWidths.rules.ts` takes the width math, with no JSX (280); `GridRow.tsx` takes
  `Row` with `Compare` and `nameOf` (799); `GridBands.tsx` takes the lines across the table, `Detail`, `KindRow`,
  `GroupRow` and `DefaultValue` (319).
- **Importers.** The test imports `gridAtom` and `reasonColumn` from `ReviewGrid.tsx`, which re-exports them, with
  the action types `ReviewQueue.tsx` imports. `ReviewRegion.component.tsx` takes `GridScope` from the atoms file, in
  the same commit. No test changed.
- **Moved by line, not retyped.** A script moved each declaration with the comment above it, and kept each file's
  imports to the names its body uses. The old file and the five new ones were then compared line for line. What
  differs: the imports, each new file's two-line header, `export` on the names another file now takes, the enum
  guards declared again in each file that uses them (as `parts.tsx` and `ReviewQueue.tsx` already do), lines the
  formatter wrapped again, and one thing more.
- **The one thing more.** `cellText`, `xsButton` and `lineMatch` take two arguments and are now exported, and the
  package stood at its strict ceiling (198 of 198): exported as they were, `lineMatch` made it 199. Each is wrapped in
  `dual(2, ...)` with both signatures, its body unchanged, and is still called as before. `lineMatch`'s cases became
  the type `LineCases`, and its signatures state the type it had (`R | Unify<R>`, since `Entry.match` unifies).
- **Ledgers.** The fast-refresh ledger holds `ReviewGrid.tsx` to 2 (its two re-exports), down from 4: `actionsFit`
  and `GridScope` now live in `.ts` files. The two new `.tsx` files export components only. The strict count is 198,
  as on `main`.
- **Checked:** `env -u TERMINAL_EMULATOR bun run check:full` on the split's commit, 135 of 135 tasks (84 from turbo's
  cache), with no test file changed; the review package's 144 tests among them.
- **Seen on screen**, on a fresh database (`bun run db:reset`, then the dev server from this tree on port 5181),
  signed in as Dana: "Use items_messy.csv" read Needs a decision 24, Cannot import 21, Ready 155, All 200. The SKU
  kind's heading and its group heading drew above rows 148 and 195; "Accept for the 2 ticked" said "2 fixes accepted".
  Under Cannot import, row 91's expand button opened its detail (Unit of measure BX, Dimensions
  `{"length":31.2,"width":41.4,"unit":"cm"}`); "Fix dimensions", 12 typed in Height, Save: Cannot import 20, Ready
  156, "Import 156, skip 44". Ctrl+Z read "Import 155, skip 45", Ctrl+Y "Import 156, skip 44". Under Date, "Use
  2024-04-06 (month first)" on row 44: Needs a decision 23, Ready 157. "Import 157, skip 43", then "Import 157 items"
  in its dialog: the Result read Imported 157, Not imported 43, Already there 0, All 200, each row left out with its
  reason. No error in the browser's console.
- **The same view on `main`'s code.** With `main`'s `ReviewGrid.tsx` and `ReviewRegion.component.tsx` put back in
  the same running server and the same saved review, the Date view's table was the same to the pixel
  (`magick compare`, 0 pixels differ in the table's area).
- **Seen, and already so on `main`:** at 1440 px a Guess heading's answers cover the end of its question ("…or
  2024-06-04 (d"), and a row's two picks are cut with an ellipsis. Not touched here: a split changes no drawing.

**`InfraSetup.task.ts`.**

- **The cut, said before it was made.** The file keeps what `infra setup` runs: `setup`, its steps' Effects and
  what they ask the tools (`heard`, the answers' schemas). Four parts leave it, each a kind the tool layer holds:
  `InfraSetup.schema.ts` (the shapes: the sizes, roles, targets and steps, the options, what was found, the stop),
  `InfraSetup.rules.ts` (the file names and variables, and the reading of the two references files and of the tools'
  words), `InfraSetupSteps.rules.ts` (the steps as data and what a run and a dry run say of them) and
  `InfraSetupProfile.task.ts` (the two steps of an Alchemy profile and its state store). The old path keeps
  exporting every name the test imports, and the two other commands that import from it.
- **Why the shape laws shape the cut.** A ledger refuses a file main does not list ("a ledger only loses files. Fix
  the file instead"), so a counted place cannot move with its number: what moves is fixed, and the old file's number
  falls. Everything counted that does not have to move stays: the answers' schemas (R6), the three `typeof X.Type`
  of `cloudflare`, `loggedIn` and `subdomainSaid`, and the Effects of every step but the profile's.
- **Made as said.** `InfraSetup.task.ts` is 845 lines; the new files are 226 (`.schema.ts`), 393 (`.rules.ts`), 445
  (`InfraSetupSteps.rules.ts`) and 341 (`InfraSetupProfile.task.ts`). No importer changed: the old path re-exports the
  27 names the test imports, and `SetupSize` and `CloudflareId` for the other two commands.
- **Moved by line, not retyped**, as `Review.rules.ts` was: a script moved each declaration with the comment above it
  by its lines, refusing a line placed twice or not at all, and the old file was then compared with the five line for
  line. What differs: the imports and re-exports, each new file's two-line header, a second `$I` of the same name (so
  every schema keeps its identifier), `export` on 21 names now imported across files, lines the formatter wrapped
  again, and the fixes below. No body changed.
- **The fixes, all types.** The ten exported schemas moved write out their `Encoded` (`CloudflareId` and
  `OnePasswordId` also their own type line), and `laws encoded --write` added them to the generated
  `test/Encoded.types.test.ts`, the one test file touched. The four profile steps state `Effect.fn.Return<…>`, as do
  the two generators inside one, and the four of three values are `dual(3, …)`. Nine helpers now exported with two or
  three values are `dual` too. Each is still called as before. The ledgers fall: `fn-return` 14 to 8,
  `dual-generators` 9 to 5, `schema-types` 14 to 4; `opaque-structs` stays at 7.

**`Release.task.ts`.**

- **The cut, said before it was made.** The file keeps `release` and `release verify`: their findings, what they
  print, and every Effect that asks git. One part leaves it: `ReleaseVersion.rules.ts`, functions that ask for no
  service, covering a version read and written, the branch of a version and the line of a branch, the notes, the
  version file and the lockfile, and `git cherry`'s lines read whole. Nothing of it is counted by a shape law, so no
  ledger moves. `next` stays because it reads `ReleaseKind`, a schema `schema-types` counts here; moving it would mean
  moving that schema with its `Encoded` written out. The old path keeps exporting every name the test and the
  command import.
- **Made as said, but for the order.** `Release.task.ts` is 935 lines and `ReleaseVersion.rules.ts` 180. The order
  of versions (`byVersion`) stays, and `highest` with it: an exported `Order` is a function of two values, which the
  type-check refuses without a pipeable form, and wrapping an `Order` is a change to what it is.
- **Moved by line, not retyped**, by the same script and comparison. What differs: the imports and the re-exports of
  `comparedOf`, `notesOf` and `versionOf`, the new file's header, `export` on the five names the task file now
  imports, and `withVersion` and `lockWithVersion`, of two values each, wrapped in `dual(2, …)`, their bodies
  unchanged. No ledger moved.
- **Checked:** `bun run check:changed` and `env -u TERMINAL_EMULATOR bun run check:full` (see the pull request), no
  test file changed.

**Eight more files** (pull request 115, lanes each in its own worktree). `ReviewGrid.tsx` and `InfraSetup.task.ts`
and `Release.task.ts` were split on `main` by pull requests 109, 111 and 116 meanwhile, and `Scratch.task.ts` is in
112: those splits stand, and this one's lanes for them were dropped.

- **A file is never added to a ledger**, so code that moved into a new file passes every law there with no ledger
  line. That made this more than a move: a moved generator states its `Effect.fn.Return`, one of two values or more
  is wrapped in `dual` with both signatures, and a moved schema writes out its types. Each old file's ledger numbers
  were lowered as the laws printed. Named structs stayed in their original files, so none became an `S.Opaque` class.
- **Re-exports.** Where the names other files import are themselves past 1,000 lines (`ReviewDraft.rules.ts`,
  `ReviewRegion.schema.ts`), whole groups moved and are re-exported by name from the original
  path, as `packages/access/model/src/Access.memory.ts` does. No importer and no test changed in any of the eight.
- **Two functions cut**, by his answer: `ImportStoreD1` (eight factories in `packages/catalog/host/src/internal/`)
  and its twin `ImportStoreMemory` (three in `packages/catalog/model/src/internal/`). In the D1 store the sixteen
  moved generators of two values or more take their subject first: parameters reordered, not renamed, one call in
  `matchColumn` changed to match, and fifteen wrappers in `ImportStore.of` that only swapped the order are gone. The
  SQL text is unchanged. `ItemsGuard` is exported with its types written out, and the host package has its first
  generated `test/Encoded.types.test.ts`.
- **The region's lazy phone drawer** is the one `internal/parts.tsx` already had, now exported: the component's
  split had moved its own lazy import into a new file, where the promises law counts its `.then`.
- **Left whole, under 1,000 without a cut:** `RegionBody` (784 lines) in `ReviewRegion.component.tsx` and `runIn`
  (about 500) in the draft world's commands.
- **Close to the line:** `ReviewRegion.schema.ts` 968 and `ReviewRegion.component.tsx` 964 will pass 1,000 again
  with little growth.
- **Checked:** `env -u TERMINAL_EMULATOR bun run check:full` on the branch with `main` at `ad5c0559` merged in, 135
  of 135, the slow server tests on D1 and on the twin among them. No test file changed but the generated drift tests
  of `packages/review` and `packages/catalog/host`. **Not seen on screen:** no import was put through Confirm or a
  take-back in a browser.

**`Scratch.task.ts`.**

- **The cut, said before it was made.** The file keeps the scratch commands (`scratchNew`, `scratchList`,
  `scratchCheck`, `scratchTest`, `scratchEnd`), their shapes and what they print. Two parts leave it, and neither
  holds a place a shape law counts, so nothing is fixed and no ledger moves: `ScratchDirectives.rules.ts` (where a
  file turns a check off: the Effect directive, `@ts-nocheck`, `@ts-ignore`, the two leaking comments, and the parsed
  comments they are read from) and `ScratchTools.task.ts` (the type-check, the list of the files it reads and the
  install the commands start). `bunTests` stays: it is an `Effect.fn` the `fn-return` ledger counts. The old path
  keeps exporting every name the tests and the two commands import.
- **Not cut:** the shapes and the lines they print. They are six of the file's counted places, and moving them would
  mean writing out their `Encoded`, as `InfraSetup.task.ts` had to; the file is under the line without it.
- **Made as said.** `Scratch.task.ts` is 980 lines, `ScratchDirectives.rules.ts` 162 and `ScratchTools.task.ts` 64.
  980 is close to the line, the imports and re-exports of the two new files taking back part of what left. The next
  cut, if the file grows, is the shapes and their sentences, with their `Encoded` written out.
- **Moved by line, not retyped.** By the same script and comparison as `InfraSetup.task.ts`. What differs: the
  imports and re-exports, the two headers, and `ScratchTools.task.ts`'s own `const scratchpad = scratchpadFolder`.
  No other line changed, and no ledger did: every counted place stayed.
- **Checked:** `bun run check:changed` (39 of 39) and `env -u TERMINAL_EMULATOR bun run check:full` (see the pull
  request), no test file changed.
