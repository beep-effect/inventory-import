---
type: History
title: "Step 4: a schema for every document type, the list closed at fifteen"
description: "What step 4 built (an Effect Schema per document type, the types part of docs check, docs retype, the three root index files), what the check found on the real tree and how it was cleaned, every difference between the accepted table and the files, the trust fields, the tests, and the time of a fresh docs check."
from: goals/documents-graph
---

# Step 4, 2026-12-03

**Landed.** `bun run beep docs check` holds the frontmatter of every document of `docs/`, `goals/`, `explorations/`
and the root `decisions/` to the Effect Schema of its type, one of the fifteen of
[the decision](../../../explorations/knowledge-format/decisions/2026-12-03-fifteen-document-types.md). A `type` outside
them is refused with the fifteen listed; a key the type does not declare is refused with what the type carries and may
carry; a required key missing (at the line of `type`) and a value of the wrong shape (at the line of its key) are
refused with what the key takes. On the real tree it passes and prints how many documents of each type it held.

The work was begun by a first builder that a restart cut off with nothing committed. Its files were read whole and
kept; what this lane changed in them is said below, and every number here was counted again on this branch.

## The code

In `packages/tooling/tool/cli/src/commands/`, schema first:

- `Docs/FrontmatterValue.schema.ts`, the shapes a value takes as the YAML reader gives it (YAML 1.2, core schema, so a
  day is text): `DocumentText`, `DocumentDay` (a calendar day written `YYYY-MM-DD`), `DocumentPath`, `Tags`,
  `WordList`, `TextOrList` (added here: one text or a list of texts), the literal sets `GoalStatus`,
  `ExplorationStatus`, `ExplorationStage` and `PageStatus` (each a `LiteralKit`), and `Generated` (`by`, and `at` an
  ISO 8601 time). Each carries an `expected` annotation, the words a refusal prints, so the words are written once, on
  the schema.
- `Docs/DocumentType.schema.ts`: `DocumentTypeName`, the fifteen, and one `S.Opaque` struct per type with its
  `Encoded` written out; `DocumentFrontmatter` is their union closed on `type` (`mapMembers` and
  `S.toTaggedUnion("type")`, the repository's idiom for a union told apart by a key that is not `_tag`). The
  `Decision` member is `DecisionFrontmatter` in `Decisions/Decisions.schema.ts`, and the `Decision` that `decisions
  list` decodes takes its `title`, `date` and `state` from it, so there is one Decision shape.
- `Docs/DocumentTypes.check.ts`, the types part: `TypeFinding` (`UnknownType`, `UndeclaredKey`, `MissingKey`,
  `WrongShape`, `ReadmeWords`, `Held`), the rule `typeFindings` (a function of the `DocumentGraph` and the two READMEs'
  text) and `typesCheck`, run in `docs check` after the corpus and OKF parts on the same read of the corpus. Which keys
  a type declares, which it requires and what each takes are read from the schema itself (`keysOf`), so a new document
  of a declared type with declared keys passes without anyone touching the check.
- `Docs/Retype.task.ts` and `docs retype --from <type>... --to <type>` in `Docs/Docs.command.ts`: the `type:` line of
  every document whose type is one of `--from` rewritten to one of the fifteen, one line a file, each change printed;
  with nothing to change it says so, so a second run changes nothing.
- `Docs/Okf.check.ts`: the note on folders whose root has no `index.md` declaring `okf_version` is now a refusal
  (`NoRootIndex`), and the step-3 rule that a goal's or exploration's `status` is one its README names moved out of it
  (below).
- `Docs/Graph.task.ts`: `docs graph` marks a type no schema declares and says how many of the types are of the fifteen.
- `Decisions/Decisions.schema.ts`: `DecisionFile` no longer takes a decisions folder's `index.md`, which OKF reserves;
  without that, `decisions/index.md` would have been held as a decision.

**One source of the status words.** The schemas are the source: `GoalStatus` (`active`, `done`, `dropped`),
`ExplorationStatus` (`active`, `parked`, `graduated`, `dropped`) and `ExplorationStage` (`capture`, `research`,
`shape`, `graduated`), as [our statuses stay](../../../explorations/knowledge-format/decisions/2026-12-03-our-statuses-stay-as-they-are.md)
names them. `goals/README.md` and `explorations/README.md` still name them for a person, in backticks after the key, and
the types part reads each README from the tree and refuses it when its words differ from the schema's
(`ReadmeWords`). So step 3's rule (a status its README names) is now held by the schema, and the README is held to the
schema, not the other way round.

## What the check found on the real tree, and how it was cleaned

The first builder's work was committed (`b26a625b`) with its 23 rewritten `type:` lines put back, so the check would
see main as it is. `git merge origin/main` brought main to `8dc7859d`. `bun run beep docs check` then printed, at
14:44 UTC (each refusal's second line, the list of the fifteen, left out here):

```text
docs:check FAIL  docs/architecture.md:2 gives `type` "Architecture Overview", which no schema declares. A document's type is one of
docs:check FAIL  docs/auth.md:2 gives `type` "Integration Guide", which no schema declares. A document's type is one of
docs:check FAIL  docs/kit.md:2 gives `type` "Component Guide", which no schema declares. A document's type is one of
docs:check FAIL  docs/operations.md:2 gives `type` "Tooling Guide", which no schema declares. A document's type is one of
docs:check FAIL  docs/patches.md:2 gives `type` "Tooling Guide", which no schema declares. A document's type is one of
docs:check FAIL  docs/patterns.md:2 gives `type` "Code Patterns", which no schema declares. A document's type is one of
docs:check FAIL  docs/qa/QA.md:2 gives `type` "QA Report", which no schema declares. A document's type is one of
docs:check FAIL  docs/qa/README.md:2 gives `type` "Folder Guide", which no schema declares. A document's type is one of
docs:check FAIL  docs/reference.md:2 gives `type` "Tooling Guide", which no schema declares. A document's type is one of
docs:check FAIL  docs/releasing.md:2 gives `type` "Tooling Guide", which no schema declares. A document's type is one of
docs:check FAIL  docs/review-table.md:2 gives `type` "Component Guide", which no schema declares. A document's type is one of
docs:check FAIL  docs/reviewing/recurring-defects.md:2 gives `type` "Lesson", which no schema declares. A document's type is one of
docs:check FAIL  docs/reviewing/screen-review.md:2 gives `type` "Playbook", which no schema declares. A document's type is one of
docs:check FAIL  docs/scratchpad.md:2 gives `type` "Tooling Guide", which no schema declares. A document's type is one of
docs:check FAIL  docs/standards/schema-first-development-prompt.md:2 gives `type` "Playbook", which no schema declares. A document's type is one of
docs:check FAIL  docs/sync-commands.md:2 gives `type` "Tooling Guide", which no schema declares. A document's type is one of
docs:check FAIL  docs/upstream-drizzle-check-helper.md:2 gives `type` "Upstream Note", which no schema declares. A document's type is one of
docs:check FAIL  docs/upstream-internals-of-the-vendored-packages.md:2 gives `type` "Upstream Note", which no schema declares. A document's type is one of
docs:check FAIL  docs/upstream-lock-rule-by-its-name.md:2 gives `type` "Upstream Note", which no schema declares. A document's type is one of
docs:check FAIL  docs/upstream-prover-schema-guards.md:2 gives `type` "Upstream Note", which no schema declares. A document's type is one of
docs:check FAIL  docs/upstream-prover-struct-defaults.md:2 gives `type` "Upstream Note", which no schema declares. A document's type is one of
docs:check FAIL  explorations/erp-ontology/assets/audit/archives/thread/README.md:2 gives `type` "note", which no schema declares. A document's type is one of
docs:check FAIL  explorations/erp-ontology/assets/requirements/scope.md:2 gives `type` "Scope", which no schema declares. A document's type is one of
docs:check FAIL  explorations/ideal-architecture/decisions/2026-12-03-a-kinds-copy-file-and-laws-live-in-a-file-beside-the-registry.md:6 gives `supersedes` a list, which a Decision does not take: its `supersedes` is
    text (docs/laws.md).
docs:check FAIL  explorations/ideal-architecture/decisions/2026-12-03-the-map-names-no-goal-or-exploration-and-links-their-indexes.md:6 gives `supersedes` a list, which a Decision does not take: its `supersedes` is
    text (docs/laws.md).
```

- **The 23 types** fold by the command, its output alone in commit `39672378` (the three runs are in its message):
  `docs retype --from "Tooling Guide" --from "Component Guide" --from Playbook --from "Architecture Overview" --from
  "Integration Guide" --from "Code Patterns" --from "QA Report" --from "Folder Guide" --from Lesson --to Guide` (16
  files), `--from "Upstream Note" --from note --to Note` (6), `--from Scope --to Reference` (1). Each run again printed
  "nothing changed". It is 23 lines, not the hundreds of files `docs/standards/sweeps.md` is written for, so it went
  in this pull request as its own commit, the command's output and nothing else, as that standard asks of the diff.
- **The two lists** were a key the schema had wrong, not a mistake in the files: `supersedes` (and `superseded_by`)
  takes one text or a list of texts (`TextOrList`). What each entry names is the decisions' own check's, which
  `decisions-frozen` landed on main during this step; this schema holds the shape only.

**`docs retype` stays** for forward folds across every file of a source type. To reverse a fold after
restoring a schema, apply a path-scoped change to the files listed in its fold record.

## Differences between the accepted table and the files

[The table](../../../explorations/knowledge-format/decisions/2026-12-03-a-type-carries-what-its-files-carry-today.md)
was checked against a count of the frontmatter keys of every document of the four folders on this branch after the
second merge of main (1,286 Markdown files, 1,280 typed, 6 reserved), made by a throwaway reader outside the
repository (Python, PyYAML; not committed). Where they differ, the schema follows the count:

| Type | Files | The table | The files, and the schema |
| --- | --- | --- | --- |
| Decision | 666 | may carry `reversal`, `supersedes` | `governs` on 14 (the decision-pointers law reads it): allowed, a list of files each maybe with `#declaration`. `supersedes` on 8 (7 lists, the one sentence of `2026-11-29-no-law-registry`) and `superseded_by` on 8 (lists): each allowed as text or a list of texts |
| History | 165 | may carry `date` | `from` on 161: allowed until step 6 |
| Research | 101 | may carry `tags` | `from` on 61: allowed until step 6 |
| Reference | 99 | may carry `tags` | `from` on 41: allowed until step 6 |
| Plan | 66 | nothing beside the two | `from` on all 66: allowed, not required, since step 6 drops it from plans |
| Goal | 63 | `status`, `from` required | as the table |
| Standard | 39 | may carry `tags`, `status` | `reach` on 36 (the map reads it): allowed, `kit`, `offered to the kit`, `offered to beep-effect` or `own` |
| Brief | 22 | as the table | as the table |
| Exploration | 15 | `status`, `stage`, `next` required | `goals` on all 15: allowed, not required, until step 7 removes it |
| Capture | 11 | nothing beside the two | `from` on 4: allowed until step 6 |
| Decisions | 6 | as the table | as the table |
| Index | 2 | as the table | as the table |
| Guide | 17 | may carry `tags`, `status` | `generated` on 1 (`docs/architecture.md`) and `reach` on 1 (`docs/standards/schema-first-development-prompt.md`): allowed |
| Note | 7 | may carry `tags` | `from` on 1: allowed until step 6. The table's decision counted 6 Notes after the fold; a fifth Upstream Note came to main since, so it is 7 |
| Glossary | 1 | may carry `tags` | the one glossary gives `tags`, so by the decision's rule (a key every file has is required) the schema requires it |

Two more counts differ from the fifteen-types decision: main named 27 `type` values when the fold ran (the decision
counted 28 earlier), and 23 files folded, not 22 (the fifth Upstream Note). The who-chose fields, `confirms` and
`decides` are on no document, so no type allows them yet; `superseded_by` is allowed on a decision because main now
carries it.

**Shapes worth saying.** A decision's `date` is text to our reader (YAML 1.2 core reads no timestamps) and is held as
a calendar day. Every Standard and Guide `status` is `draft` (29) or `stable` (10). `generated` is one mapping, `by` and
`at`. Every `tags` given is a list. `decisions list` now decodes a decision's title as non-empty text and its date as a
calendar day, as the types part does; what it prints for a decision that fails that is not verified here (no such file
is on main, and the types part refuses one).

## The trust fields

`docs/standards/honest-reporting.md` names `docs check` as the check of the trust fields. On the tree: `generated` is on
one Guide, `verified` on no document, and `status: draft|stable|deprecated` on 36 Standards and 3 Guides. The schemas
hold what is a shape: `generated` is a writer and a time and allowed only on Guide; `status` on a Standard or a Guide is
one of the three. The answered verification decision allows a reviewer and timestamp on Guide and Standard.
What no shape holds: that `generated.by` names the true writer, that an unreviewed file says `draft`, and that only the
reviewer added `verified`. The standard's `Check:` line now says so, and nothing else in it changed.

## Files changed besides the code and the fold

- `goals/index.md`, `explorations/index.md`, `decisions/index.md`: new, each `okf_version: "0.3"`, a heading and a
  link to the README (the root `decisions/` has none, so its index says what the folder holds and names
  `bun run beep decisions list`, which prints the root folder beside every packet).
- `goals/README.md`, `explorations/README.md`: what `docs check` holds of the types, and that the schemas are the one
  source of the status words.
- `docs/laws.md`: the law "A document's frontmatter decodes with the schema of its type, one of fifteen", in name
  order, and step 3's law without its README-status sentence and with the root `index.md` refused.
- `docs/standards/honest-reporting.md`: the trust fields' `Check:` line (above).
- `explorations/ideal-architecture/decisions/2026-12-03-an-unsafe-assert-approval-names-its-decision.md`: main met two
  merges (the assertion-approval decisions and `decisions-frozen`'s link check) that left this decision without the
  `superseded_by:` mark its successor's `supersedes:` asks for, so `docs check` failed on main before any part of this
  step ran. The mark was written by `bun run beep decisions supersede
  explorations/ideal-architecture/decisions/2026-12-03-an-approvals-decision-names-the-file-and-the-reason.md`, never by hand.
  Main wrote the same mark itself (pull request 881) before the third merge, which took it with no conflict, so the
  branch no longer differs from main in that file.
- `docs/commands.md`, regenerated by `bun run beep docs commands --write`; `docs/map.md` was written again and did not
  change. `CLAUDE.md` names no type that folded and says nothing of what `docs check` holds, so it did not change, nor
  did the okf and grill-with-docs skills (the okf skill's types are the format's own examples).
- No frozen log and no decision's Answer was touched.

## The census after the fold

`rg --no-filename -o '^type: .*' -g '*.md' docs goals explorations decisions | sort | uniq -c`, after the second merge
of main:

```text
    666 type: Decision
    165 type: History
    101 type: Research
     99 type: Reference
     66 type: Plan
     63 type: Goal
     39 type: Standard
     22 type: Brief
     17 type: Guide
     15 type: Exploration
     11 type: Capture
      7 type: Note
      6 type: Decisions
      2 type: Index
      1 type: Glossary
```

1,280 lines, the 1,280 documents the types part held; `git ls-files --cached --others --exclude-standard` lists 1,286
Markdown files under the four folders, the other 6 the reserved `index.md` files.

## The tests

- `test/DocumentTypes.test.ts`: one document of each type with every key it allows passes, and the count line is
  exact; the fewest keys each type requires pass; a reserved file and a document with no `type` are not held here. One
  fixture for each refusal: a type no schema declares, a key a type does not declare (with and without keys it may
  carry), required keys missing (a decision's `date`, a note's `description`, a goal's `status`, the glossary's
  `tags`), values of the wrong shape (a list title, an empty description, a scalar `tags`, a number `from`, a date in
  words, a scalar `governs`, a half `generated`, a mapping `supersedes`, an empty-list `superseded_by`), each word of
  each literal set taken and one word outside each refused (a goal's and an exploration's `status`, an exploration's
  `stage`, a Standard's and a Guide's `status`, a decision's `state`), and a README whose words differ or that names
  none. Every key of every type says what it takes from its schema.
- `test/Findings.test.ts`: the sentence of each case of `TypeFinding` and `RetypeFinding`, and the OKF part's new
  `NoRootIndex`, exactly.
- `test/DocumentType.property.test.ts`: each schema and finding generates only valid values.
- `test/Okf.test.ts`, `test/DocsCheck.test.ts`: the root `index.md` refused when missing, the README-status rule gone
  from the OKF part, and `docs check` run whole with the types part.
- `test/Decisions.test.ts`: a decisions folder's `index.md` is no decision file.

## On the real tree, and the time

After the second merge of `main` (`4e3dd0a7`), `bun run beep docs check` passed every part, printed no note, and its
last line was:

```text
docs:check OK  1280 documents held to the schema of their type: 666 Decision, 165 History, 99 Reference, 101 Research, 66 Plan, 63 Goal, 39 Standard, 22 Brief, 15 Exploration, 11 Capture, 6 Decisions, 2 Index, 17 Guide, 7 Note, 1 Glossary
```

With `author: someone` written into `docs/glossary.md` and `docs/kit.md` set to `type: Playbook` for a moment, it
failed, and both were put back:

```text
docs:check FAIL  docs/glossary.md:3 gives a Glossary the key `author`, which the type does not declare: a Glossary carries
    `type`, `title`, `description` and `tags`, and nothing else; take `author` out, or spell it as one of those (docs/laws.md).
docs:check FAIL  docs/kit.md:2 gives `type` "Playbook", which no schema declares. A document's type is one of
    Decision, History, Reference, Research, Plan, Goal, Standard, Brief, Exploration, Capture, Decisions, Index, Guide, Note or Glossary; a new one needs its schema and the owner's word (docs/laws.md).
```

After a third merge of `main` (`b15a4fab`), which brought one more history file and no finding, it passed again:
`1281 documents held to the schema of their type`, 166 of them History, and `rg '^type: '` still showed the fifteen
values and no other.

A fresh `bun run beep docs check`, three runs at 15:02 UTC with a load average of 103 to 106 on the 64 threads: 3.01,
3.01 and 2.91 s (step 3's last runs, at a load of 154, took 4.76 to 7.35 s).

**Not verified.** The check on CI's machines. The traits check (traits not checked: the traits skill's tool is not
available here). `bun run check:changed` passed but for subprocess tests of `Release.test.ts` at their 30 s limit under
the load on two of its three runs (that file does not touch this step's code); the third, before the history was
committed, passed whole.

## Round 1 review

The public command now prints schema locations for malformed decisions even when the decisions check fails.
An empty YAML key prints as `""`. Direct member and union decoding refuse excess keys. Fixtures independent
of the schemas check required, optional and excluded keys for every type. Optional values default to None in
constructors. The discriminator keys and both text-or-list alternatives describe their roles.

The verification decision allows a `verified` stamp on Guide and Standard. Writer and reviewer timestamps
must specify an ISO time with a zone on a real calendar day. The single Glossary carries tags, so the census
rule makes them required. The OKF check now finds a missing root even when its entire bundle is absent.

Retyping reads the YAML scalar range, preserves comments and line endings, and checks the decoded result.
It validates the selected files before writing, refuses symbolic links and reports an unrewritable value by path.
The help and fold record describe the command's type-wide scope. SH-2 has its original wrapping again.
Use `bun run beep docs graph` for the census. It reads frontmatter and excludes matching words in a document body.

After fetching and merging `origin/main` at `b15a4fabf` (already included), the real-tree check at
15:26 UTC took 6.62 seconds. It held 1,288 files, including six reserved files and 1,282 typed documents.
The parsed census was 667 Decision, 166 History, 99 Reference, 101 Research, 66 Plan, 63 Goal, 39 Standard,
22 Brief, 15 Exploration, 11 Capture, 6 Decisions, 2 Index, 17 Guide, 7 Note and 1 Glossary.

Main advanced again to `2e84c98cf` during verification. Its only changed file was the assertion-law test.
The merged tree passed `bun run beep docs check` in 5.22 seconds with the same census and no new findings.
Before the merge, the changed-workspace check passed 81 of 82 tasks. One assertion-law subprocess fixture
timed out at 30 seconds under load. All 40 tests in its file passed in isolation.

The final integration used `4a690d531`, which includes the repository move and the dependency command's
updated help. The commands page was regenerated from both branches. The new repository-move Decision passed
without a schema edit. The final docs check took 1.72 seconds and held 1,283 typed documents (668 Decisions)
and six reserved documents, with 6,691 links. The other fourteen type counts were unchanged.

The requested root-script sweep then landed at `c1ea8f495`. After merging it, both generated pages were
rebuilt. The script rewriter found one example in the whole-command test, where the fixture itself defines
the script; main retains that same example. The docs check at 15:45 UTC passed in 2.64 seconds, with the
same 1,283 typed documents and no new findings. The previous integration passed all 89 changed-workspace tasks.

## Round 2

Integrated main at `13169caef0a6e6e481f34a776cd0549175278784` and the who-chose branch at
`c0f52f896d22b8712b37503d9f66df87951a3045`. Decisions admit the five optional choice fields using
the same field schemas the decision check reads. That check holds their presence and relationships.
Other types refuse them. The types check runs even if a generated page or another independent check fails.
When both checks find the same malformed choice field, the command prints the decision check's explanation once.

Retyping opens all selected files for writing before the first edit. It retains a UTF-8 byte-order mark and
refuses invalid UTF-8 before writing. A failed preflight leaves every file intact. A write failure identifies
the affected file and the completed edits. An equal source and destination reports that nothing needs retyping.
The types check again names a missing lifecycle README. Writer and reviewer names must contain a nonblank
character, and a regression fixture exercises an extra key inside a stamp. Both generated pages were rebuilt.

The real-tree check at 16:07:59 UTC on December 3 held 1,296 typed documents. The parsed graph counted 676
Decision, 171 History, 99 Reference, 101 Research, 66 Plan, 63 Goal, 39 Standard, 22 Brief, 15 Exploration,
11 Capture, 6 Decisions, 2 Index, 17 Guide, 7 Note and 1 Glossary. Six reserved documents brought the corpus
to 1,302. All 6,723 internal links resolved. No document from main required a type or key change.

The full docs command exited 1. The decision on allowing `verified` on Guide and Standard, introduced by
`b3f390863` on this branch, predates the five fields and is new relative to main. The who-chose rule requires
all five on that answered decision. The review instruction protects decision files from edits. Its existing
Answer and frontmatter are intact pending the owner's resolution.

Main then incorporated the who-chose branch in `3ae21d4f68e1b4b6827897a00aaf070bedd6c797`.
After merging that revision, both generated pages were current (434 command rows and 65 module kinds).
At 16:15:04 UTC the real-tree check repeated the same census and the same single who-chose refusal.

The changed-workspace run passed 79 of 82 tasks, including all 2,505 CLI tests in 167 files.
The dual-function and tagged-constructor laws found two issues in the new test fixtures. Both laws
passed individually after the corrections. The third failure was the protected decision above.
Main advanced during that run to `8c7c423de17e965490fbcf2db9d9bc3be67cdf49`, sharing the CLI ending.
Its merge added no corpus documents. At 16:25:01 UTC the real-tree command again held all 1,296 typed
documents and refused only the branch-only decision's missing fields.
