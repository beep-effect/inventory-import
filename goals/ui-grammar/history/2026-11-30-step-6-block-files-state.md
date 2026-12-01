---
type: History
title: "Step 6, block-files rule state: a web .state.ts is one machine, read whole as <Stem>State"
description: What rule state of laws block-files reads and leaves out, the ledger marker that lets a ledger rise once for a new rule and only by that rule's places, the first run's 91 lines in catalog-web with examples, what was proven by breaking each guard, what is held by code and what by review, what was not checked, and where the build differs from the design.
from: goals/ui-grammar
---

# Rule `state` of the block-files law, 2026-11-30

The rule is Benjamin's
([the web state shape is a law from step 6](../../../explorations/module-taxonomy/decisions/2026-11-30-the-web-state-shape-is-a-law-from-step-6.md)).
This change builds it in two commits, a fix after review, and a follow-up that applies two answers of Benjamin's
(below, "The follow-up"). The first commit lets a ledger rise once. The second adds the rule.

## What the rule reads

- **The layer.** Only packages whose registry layer is `web`. Today the only web package with a `.state.ts` is
  `packages/catalog/web` (`Conversation`, `Draft` and `Upload`). `packages/access/web` is read too, but it has no
  state file.
- **The shape.** A web `.state.ts` exports `State`, `Message`, `Intent`, `initial` and `update`. It may export other
  names as well. Only a missing name is refused, one line for each.
- **The reads.** Every file in a web package must read a web state file whole, as a namespace import named
  `<Stem>State`. This covers `src/`, `test/` and a test beside its source. Three things are each one line:
  - an import that picks names (`import { Draft } from …`, or a default import);
  - a namespace import under another name;
  - `export { … } from` or `export type { … } from`, which hands names on, and `export * from`, which hands every name
    on flat. Both count as a named pick (Benjamin, 2026-11-30:
    [a hand-on of a web state file counts as a named pick](../../../explorations/module-taxonomy/decisions/2026-11-30-a-hand-on-of-a-web-state-file-is-a-named-pick.md)).
    `export * as DraftState from` is allowed.
- **Resolving a specifier.** A relative specifier is resolved from the importer's folder. A package name is resolved
  through the package's `exports`, using `resolveExport` from `Boundaries.check.ts`. So
  `@inventory/catalog-web/UploadMachine` opens `src/Upload.state.ts`. A path that names no extension is also tried
  with `.ts` and `.tsx` added.
- **Not read:**
  - the app, the client, the review region, the kit and `@inventory/form`, because none is a web layer;
  - a dynamic `import()` and a type's `import("…")`;
  - a side-effect import, because it names nothing. (`export * from` a state file was left out by the build and is
    read since the review, which Benjamin's answer above confirms; its write is `export * as <Stem>State from`. None
    is in the tree, so the ledger did not move.)
  - the generated, git-ignored `test/Encoded.types.test.ts`.

The review region's machine stays in `ReviewDraft.rules.ts`. The review region is not a web layer, so the rule never
sees it.

## The ledger rises once

Before this change, a ledger's numbers could only fall. A new rule in a law that already has a ledger adds lines to
files the ledger lists, so that law could not take on a new rule. The design said: "the ledger rises once: add
`state` to the rules, write the marker, and let the law's run write the numbers."

How it works (`internal/ledger.ts`, `readsAgainst`):

- **The law names its rules in code.** `BlockFiles.check.ts` declares
  `blockFilesRules = ["internal", "state"]` and passes it to `ledgerAgainst`.
- **The ledger says which rules it was written for**, in a marker at the root: `ledgers/block-files.reads.json`,
  which holds `{ "reads": ["internal", "state"] }`.
- **The marker must equal the law's list exactly**, or the ledger is refused. Each case has its own sentence: the
  marker is missing, the marker is not a list, or it is a different list.
- **A ledger with no marker reads as the law's first rule alone.** Every ledger written before today therefore needs
  no file. A law that hands no rules is compared exactly as before.
- **The ledger may rise while the one base it is compared with lacks a rule.** That base is CI's `LEDGER_BASE` when
  one is given (CI names one only for a push to main or a release branch), else where HEAD left main. Since the
  follow-up, where HEAD left main is no second base beside a `LEDGER_BASE`. While it rises:
  - a number may go up, and a file may be newly listed, by the places the new rule finds in that file now, and no
    more (the follow-up; before it, by any number);
  - a line for a file that is not there is still refused, and so is a `from` that main does not list.
- **Once main holds the marker, the ledger only falls again.** A test runs this over a series of commits: the
  change's checks against main rise, a check against a `LEDGER_BASE` that holds the marker rises no further, main's
  push of the merge rises (against its before, and with no `LEDGER_BASE`, against the commit before HEAD), and the
  next push to main does not.

Why this design and not another:

- **A rise shows up in the law's diff.** The marker must equal a list in the law's code, so a ledger can rise only in
  a change that edits the law.
- **A rise happens once per rule.** Main holds the new list after the merge.
- **No other law is touched.** Laws that hand no rules are untouched.

Other designs were set aside:

- **A flag or an environment variable** would let any change raise a ledger.
- **A commit-message marker** would not be in the tree.
- **A ledger per rule** would split block-files' one count of places per file. The ledger's rule is to count every
  line a law writes about a file, whichever rule wrote it.

## The first run

The run came after the pilot's two `Notices` imports were changed to read the file whole:

- `Notices.rules.ts` now has `import * as DraftState from "../Draft.state.ts"`.
- `Notices.runtime.ts` now has `import type * as DraftState`.

| Package | Rule | Lines | Files |
| --- | --- | ---: | ---: |
| `packages/catalog/web` | `state`: a machine name missing | 15 | 3 |
| `packages/catalog/web` | `state`: a state file not read whole, in `src/` | 39 | 20 (12 under `src/internal/`) |
| `packages/catalog/web` | `state`: a state file not read whole, in tests | 37 | 25 |
| `packages/catalog/web` | `internal` (already listed) | 40 | — |
| `packages/access/web`, and the other packages' parts | — | unchanged | — |

After the change, catalog-web's part lists 76 files at 131 places: 40 `internal` + 15 names + 76 imports. 36 of
those files are new to the ledger. 12 files that were already listed for `internal` went up, to 2, 3 or 4. The law
read 1431 files in 34 packages when it was built (1346 before; 1444 once main was merged in, before the follow-up and
after it). The ledger now lists 132 files in all; before, it listed 96.
The other parts did not change: client 7, review 35, access/web 8, form 2, ui 4.

Two examples:

- `Conversation.state.ts`, `Draft.state.ts` and `Upload.state.ts` each export none of the five machine names, so each
  has 5 lines. For example: "packages/catalog/web/src/Draft.state.ts exports no State: …".
- `Upload.atoms.ts` line 72, `export type { UploadState } from "./Upload.state.ts"`, hands a name on. The line says
  to hand the file on whole (`export type * as UploadState from …`) or to let its readers import it whole.

Eight of the test lines import `../../src/Draft.state.ts` by name. Seven lines reach a state file through
`@inventory/catalog-web` package keys.

Before the pilot's fix, the run counted 78 import lines in 47 files. The critic's census counted 75 lines in 46 files
(src 21, tests 25). Part of the difference is that the critic did not count hand-ons, such as `Upload.atoms.ts:72`
above. The rest of the difference was not traced.

## Proofs

Each guard was broken once, the test was seen to fail, and the code was restored.

**Part one, the marker (7 breaks):**

- marker equality;
- the missing-marker sentence;
- an undecodable marker;
- a rise against a base without the marker;
- the hold once the base has the marker;
- the cap on carried lines while rising;
- the pass-through for a law with no rules.

**Part two, rule `state` (11 breaks):**

- each of the five names in `missingNames`;
- the picked import;
- the wrong namespace name;
- the hand-on;
- package-key resolution;
- reading `test/`;
- reading a test beside its source.

**The follow-up (5 breaks):**

- where HEAD left main put back as a second base: the push-series test fails (against a `LEDGER_BASE` with the
  marker, the new line passes);
- the number cap lifted while rising: the cap test fails;
- a new file let in at any number while rising: four tests fail;
- the new rule's places taken out of a carried group's cap: the carried-line test fails;
- the law handing every line as rule `state`'s: the block-files rise test fails (a new `internal/` file passes).

**After the review (2 breaks):** with `export * from` read as nothing again, the shapeless tree's test fails; with
`ledgerNames` reading `.reads.json` again, the new `ci ledger-base` test fails. Each passes once restored.

**The pilot.** With the `Notices.rules.ts` import changed back to `import { … }`, the real-tree test fails. It passes
again once the fix is restored.

**On the real tree:**

- Taking `UploadOwner.test.ts`'s line off the ledger makes the law refuse that file.
- Deleting `ledgers/block-files.reads.json` makes the law refuse the ledger with the missing-marker sentence.
- Both were restored.

## The follow-up: Benjamin's two answers

This run changed no count: `bun run block-files:check` said "1444 files in 34 packages, ... the 132 files
ledgers/block-files.json lists, each at its number" before it and after it, and the same against a `LEDGER_BASE` set
to where the branch left main.

**The hand-on.** Benjamin answered "Yes, count both": `export { X } from` and `export * from` a web state file are each
a line of rule `state`. The code already counted both. The sentences that told the point as the build's own choice
(the headers of `stateFilesCode.ts` and `BlockFiles.check.ts`'s `readWhole`, the block-files bullet of docs/laws.md,
docs/ui.md's state file rule, and this file) now cite the decision.

**The rise, held to the change that adds the rule.** The decision says a ledger "may rise in that pull request, and
only falls again after it". As built, the rise was wider in two ways: where HEAD left main counted as a second base
beside a `LEDGER_BASE`, and while the ledger rose, every rule's numbers were uncapped. What was built:

- **(a) One base.** The ledger rises only against the commit it is compared with. A `LEDGER_BASE` that holds the
  marker with every rule lets nothing rise, whatever main holds. Before, where HEAD left main lifted the cap there
  too. This moves no CI path of main or of a pull request: on a push to main, where HEAD left main is HEAD, and a pull
  request's check has no `LEDGER_BASE`. It matters for a release branch's push and a local run that sets
  `LEDGER_BASE`; what bounds a pull request's checks is the per-rule cap below.
- **(b) The merge base needs nothing more.** When the base is where HEAD left main, the ledger rises only if that
  commit's marker lacks a rule. HEAD's marker must equal the law's list, or it is refused. So the marker's change is
  always among the commits being judged when the ledger rises. No code was added for this.
- **The cap stays on for the rules main already reads.** One number a file means the ledger cannot tell which rule a
  place belongs to, but the law can: it hands `ledgerAgainst` the places each rule finds in each file now (`placesIn`:
  rule `state`'s lines, and every other line as rule `internal`'s). While the ledger rises, a number may be at most
  main's number plus the new rule's places in that file. A file main does not list comes in at no more than those
  places, and carried lines at no more than their sources and those places. This is sound because main's number held
  every place the old rules found, and the law refuses a number that is not its file's places. On the real tree, the
  rise against main passes under this cap: every file's rise is rule `state`'s places. Which lines are rule `state`'s
  is held by a test (`BlockFiles.test.ts`, "while it rises, counts a web test's ..."): a web package's test and a
  test beside its source come in by their state picks, and a model package's test, whose picks are rule `internal`'s,
  is refused. Counting a model test's picks as `state`, or leaving either web test's out, each fails it.
- **A line for a file that is not there** is refused once while the ledger rises, as missing; the rise's sentence,
  which told the person to fix the file's places, is no longer said beside it.

What stays held by review, because git cannot tell it:

- **A branch stacked on the change before it merges.** To git it is the change plus more commits. Its checks against
  main rise with it until the change is on main, but only by the new rule's places, like the change's own checks.
- **The reviewer's proposal**, that where HEAD left main counts only when the branch's diff changes the marker, would
  not close this: a stacked branch's diff against main holds the marker's change too.
- **A pull request's checks have no `LEDGER_BASE`.** CI names one only for a push to main or a release branch, so each
  check of the pull request is compared with main. Each such check may rise by the new rule's places, so a later push
  may add more of them. It cannot add places of the rules main reads.
- **Which rule the law says a line under** is the law's own code, seen in its diff. A renamed rule reads as a new one.

## Not checked

- **CI's push step with a real `LEDGER_BASE`.** It was exercised only in a test repository with `vi.stubEnv`.
- **`Ci.task.ts` `ledgerNames`** read `ledgers/block-files.reads.json` as a ledger named `block-files.reads.json`, so
  every base candidate from before the marker was passed over for every law. Since the review it reads no
  `.reads.json` as a ledger part, and `test/Ci.test.ts` holds it (a base without the marker is still chosen).
- **CI's push step against main with the marker.** No push to main has run with this change; the merge and the
  next push were run only in planted repositories (`LedgerReads.test.ts`).
- **`Conversation.state.ts`'s five lines.** The sentence tells it to export the machine's names, but the decision of
  2026-11-29 makes it a value and a `.browser.ts`, since it holds no machine; its lines leave with that rename.
- **The pilot's real-tree test** asserts that `Notices` reads a state file at all, so a reshaping that moves `Notices`
  off `Draft.state.ts` (step 12) fails it while the rule still holds; such a change drops that assertion.
- **The 3-line difference from the critic's census.** It was not traced line by line.
- **The screens.** Nothing on screen changed. The pilot's change is to imports only. The package's type-check and the
  `Notices` tests pass.

## Where the build differs from the design

- **The marker is one file per law, at the root**, not one per package part, because the rules belong to the law.
  `turbo.json` adds it to `//#block-files:check`'s inputs.
- **A ledger with no parts needs no marker.** Without this, every test tree with a clean ledger would have needed one.
- **Hand-ons are counted.** `export { X } from` and `export * from` a state file are each one line, like a pick. The
  design named only imports; Benjamin's answer of 2026-11-30 confirms it.
