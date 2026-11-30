---
type: Plan
title: "change-classification, plan"
description: The steps of the change-classification goal in order, what each waits on and what it returns.
from: explorations/ideal-architecture
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance. Status is one of `todo`, `doing`, `done`; `built` is written
and passing `bun run check`, and not yet seen on a run of CI. Benjamin said to build on 2026-11-29.

| # | Step | Returns | Waits on | Status |
| --- | --- | --- | --- | --- |
| 1 | The schema: `ChangeProfile` (the job, `documentsOnly`, `run`, the first file that decided it, the reason when everything runs), the documents table and the one always-run list, in `commands/Check/`; `check affects` and `check changed` read the shared list | closes `check changed`'s gap; nothing on CI yet | nothing | done [notes](history/2026-11-29-status-notes.md) |
| 2 | The pure classifier and `beep check profile <job> <base>`, each job's subjects in one table, the inputs a task reads outside its workspace counted as its own, with the tests in SPEC | the command every later step asks | step 1 | done [notes](history/2026-11-29-status-notes.md) |
| 3 | `beep check replay`: every merged pull request classified and compared with its run's job results; the table written below | the evidence; no skip is enforced before it reads 0 | step 2 | done [notes](history/2026-11-29-status-notes.md) |
| 4 | Documents only in `ci.yml`: `rest` runs the root laws alone, every other job skips its work | about 9 of 11 minutes on 14 of the last 60 pull requests | step 3 | done [notes](history/2026-11-29-status-notes.md) |
| 5 | Per-job relevance in `ci.yml`: `web`, `slow`, `prove`, `verify`, `fold`, `reason`; `two-reviewers` moves from `check affects` to `check profile` | the jobs a tooling-only or one-package change cannot reach | step 4 seen on CI | done [notes](history/2026-11-29-status-notes.md) |
| 6 | `deploy.yml`'s preview and `fallow.yml`'s audit ask the profile and say why they skipped | a deploy and an audit on documents-only pull requests | step 4 seen on CI | done [notes](history/2026-11-29-status-notes.md) |
| 7 | The acceptance runs (a `goals/` change, a `@inventory/ui` change, a tooling change, a change to the table, a red part), the documents, and ci-speed's pointer | the goal's closing note | steps 5 and 6 | done [notes](history/2026-11-29-status-notes.md) |

## Blocker

None since 2026-11-29: steps 4 to 6 are on main and the runs are read ("Step 7" below). What it was: the acceptance
runs of step 7 need steps 4 to 6 on main: a pull request that changes a workflow runs everything, so
none of the four pull requests shows a skip in its own run. Merging is Benjamin's. After the merge, the first
documents-only pull request is the first run to read; SPEC's acceptance list says what to read from it.

## Choices made along the way

- **Each job asks, and ends `success`.** The other shape, one classify job with an `if:` on the rest, was set aside
  because both required gates would have to tell a wanted `skipped` from an unwanted one.
- **`two-reviewers`' step is the pattern**: `check profile` is `check affects` with the documents rule and the
  job's subjects moved out of the workflow into the CLI.
- **The base a job asks with is `HEAD^1`** (2026-11-29, after the goal's closing note): the first parent of the
  merge commit the run checks out, which is the main the merge was made on. Before, each step passed the event's
  `base.sha`. On #220, a documents-only pull request, that was `354917c4` while the merge was made on `c21eff2a`,
  two merges later, so fallow's profile said "runs: 263 changed files since 354917c4 hold code" and the audit ran
  over main's own files. A stale base only ever ran more, never less. Seen on CI on #250, a documents-only pull
  request merged after it (run 46332292453): each job printed `BASE: HEAD^1`, and `rest` said "runs the root laws
  only: the 1 changed file since 21ebfdaa is a document", 21ebfdaa being the main the merge was made on.

## Step 1

`commands/Check/CheckProfile.schema.ts` holds the always-run list (`alwaysRun`), the documents table (`documents`)
and the profile's schema (`ProfileJob`, `ChangeKind`, `ChangeProfile`). `check affects` lost its own list
(`everyInstallReads`) and `check changed` its four file names.

- **The list has two kinds of entry.** `install` is what every install reads; `rules` is what decides a skip (every
  workspace's `package.json`, `.github/workflows/`, `commands/Check/`). `check affects` runs on either. `check
  changed` takes only `install` as a change to every package: turbo already selects a workspace by its own
  manifest, and with `rules` counted one added dependency would run every package's tests before a commit.
- **What changed for `check changed`**: a change to only `.bun-version`, `.tool-versions`, `bunfig.toml`, a patch
  or `vendor/` now plans every package; before, it planned the root laws only (`CheckProfile.test.ts`, "what check
  changed takes as a change to every package").
- **What changed for `two-reviewers`**, which asks `check affects`: it now also runs on a change to any workspace's
  manifest, to any workflow (before, `ci.yml` alone) and to the `Check` commands.
- **A document is markdown only.** The three folders hold 768 `.yaml`, 10 `.ttl`, 8 `.rq` and 3 `.json` files
  beside 260 `.md`; the ontology's tasks read them, so they are code.
Checked: `bun run check:changed`, 46 of 46 tasks, the CLI's 1,192 tests among them. Not checked: `check changed`
was not run on a tree with only `.bun-version` changed; the test holds the pure half (`installChanged`).

## Step 2

`bun run beep check profile <job> <base>` prints a sentence, `documents=true|false` and `run=true|false`. The pure
half is `changeProfile` in `CheckProfile.schema.ts`; `CheckProfile.command.ts` reads git, the manifests and every
`turbo.json`. In order: a file on the always-run list, then a path nothing knows, each run every job; documents
only runs `rest` alone; code runs a job when a file is in a workspace its subjects reach, or is read by a task of
one. No job in a workflow asks it yet.

- **Each job's rule is one table, `jobs`.** `rest` and `fallow` run on every code change. `web` and `preview` name
  their workspaces, `two-reviewers` its ten. `slow`, `prove`, `verify`, `fold` and `reason` name the turbo tasks
  they run, and their subjects are the workspaces that have that script, so a package that gains a `prove` script
  is a subject without an edit here.
- **The documents a task reads are not a list.** SPEC asked for a list regenerated by a test from every
  `turbo.json` and the test sources. Instead the command reads every `$TURBO_ROOT$/` input when it is asked, so
  there is nothing to regenerate: `explorations/erp-ontology/DECISIONS.md`, which the ontology's tests read, is
  code and runs `reason`. The test sources were read once by hand: 26 documents are named in a package's files,
  every one in a comment, a message or a fixture written to a temporary folder; none is read from the tree. A test
  that reads a document without naming it in its task's inputs is not caught here, nor by turbo's cache.
- **An input the root gives every workspace's task runs every job** (`vitest.shared.ts`, `.oxlintrc*.json`), as
  does any other root file in no workspace: the `Unknown` kind.
- **A file one workspace's task reads from another reaches both**: `packages/infra/src/Inventory.stack.ts` is the
  infra package's and an input of the CLI's tests.
- **No file changed runs everything.** It cannot be told from a diff that was not read.
- **An unknown job is a failure** (exit 1, with the list of jobs), the one way the command is red on purpose.

Seen in this worktree, each with one untracked file and `HEAD` as the base:

| The file | Job | What it printed |
| --- | --- | --- |
| `goals/change-classification/tmp-probe.md` | `rest` | "runs the root laws only", `documents=true`, `run=true` |
| the same | `fold`, `preview` | "skips: … a document", `documents=true`, `run=false` |
| `packages/ontology/src/tmp-probe.ts` | `rest` | "runs: … every code change runs it", `run=true` |
| the same | `reason` | "runs: 1 of 1 changed file … reach it, first … (@inventory/ontology)", `run=true` |
| the same | `web`, `prove` | "skips: none … is in the 16 (11) workspaces it reaches", `run=false` |
| `tmp-probe.txt` at the root | `web` | "runs: … it is no document, in no workspace and no task's named input", `run=true` |

Before the step was committed every job answered "runs: … commands/Check/Check.command.ts changed …, and a skip is
decided by packages/tooling/tool/cli/src/commands/Check/". `check profile lint origin/main` printed "No job is named
lint" and exited 1. `check profile web 0000000000000000000000000000000000000000` printed "runs: HEAD has no merge
base with 0000…, so the change could not be read", `run=true`, exit 0. A `packages/foundation/ui-system/ui` file and one CLI law were
seen in tests on this repository's own graph only (`CheckProfile.test.ts`, "on this repository").

Checked: `bun run check` after main was merged in, 134 of 134 tasks, the CLI's tests among them. Its first run
had two CLI tests time out at 30 s (`OxlintReport.test.ts`, `Release.test.ts`); the second passed with no change.

## Step 3

`bun run beep check replay` takes every pull request merged into main, and every commit each brought (each was a
head CI ran on; the red runs are among the earlier ones, since a merged head is nearly always green). For each
commit it asks today's profile for every job and sets it beside how that job's check last ended there. Only a run
that passed or failed counts. Run on 2026-11-29, main at `f8cda685`: 157 merged pull requests, 945 commits, 329 of
them with checks.

| Job | Runs | Red | Would be skipped | Skipped and red |
| --- | --- | --- | --- | --- |
| `rest` (its package tasks, on documents only) | 213 | 13 | 33 | 1 |
| `web` | 223 | 4 | 55 | 1 |
| `slow` | 211 | 1 | 35 | 0 |
| `prove` | 215 | 1 | 64 | 0 |
| `verify` | 218 | 1 | 65 | 0 |
| `fold` | 212 | 1 | 53 | 0 |
| `reason` | 268 | 1 | 83 | 0 |
| `two-reviewers` | 33 | 0 | 8 | 0 |
| `preview` | 126 | 102 | 23 | 18 |
| `fallow` | 8 | 0 | 0 | 0 |

The skipped reds, each read from its run's log:

- **`rest`, #99 at `957f4c1c`** (three documents changed). The two tasks that failed were `//#opaque-structs:check`
  and `//#schema-types:check` ("2 of 120 tasks failed"): root laws, which a documents-only run still runs. The
  profile would have shown this red. Not a miss.
- **`web`, #53 at `155d2f6e`** (one file changed, `apps/inventory/test/server/ItemChecks.slow.test.ts`). What failed
  was `@inventory/catalog-web#check`: "check:strict FAIL the count fell to 146: set "ceiling" to 146". The web
  package's own count against its own ceiling, which a test file of the app cannot move; the web package does not
  depend on the app. The red came with the branch's base, and a skip here would have hidden nothing the change
  did. Not a miss of the profile; main's own run is what shows such a red.
- **`preview`, 18 commits.** The preview was red on 102 of its 126 runs, whatever changed: the previews' account
  has Cloudflare Access off, which is Benjamin's to turn on. These say nothing about the profile.

So no job the profile would skip was red because of the change it was skipped for. The limits of this evidence:

- The profile is today's: the workspaces and `turbo.json` inputs as they are now, not as they were at each commit.
  A file of a package since renamed or removed is a path nothing knows, which runs everything, so old commits are
  skipped less often here than they would have been.
- Few runs were red at all outside `preview`: 22 over the eight other jobs.
- 616 of the 945 commits have no checks: a push replaced before its run started, or one GitHub no longer holds.
- Commits pushed and then replaced by a force-push are not in the history and were not read.

A replay asks GitHub once for each commit, 945 requests of the 5,000 an hour every tool here shares; it took 54 s.
Run it when the documents table or a job's rule changes, not in CI.

Checked: the two logs above were read with `gh run view --log-failed`; `CheckReplay.test.ts` holds the counting and
that each job's check name is a job's name in a workflow.

## Step 4

On main since 2026-11-29: pull requests #171 (steps 1 and 2), #188 (step 3) and #194 (this step). The pull request
that added this sentence changes this file only, so its own run is the first to show the skip.

- **`bun run beep check laws`** runs the `//#` words of the root's `check` script and nothing else, through the
  same runner as `bun run check`. `check changed` reads the same words from the same place.
- **In `ci.yml`**, `rest`, `web`, `slow`, the three parts of the proofs and `reason` each ask
  `beep check profile <job>` after the install, on a pull request only. A push asks nothing, so main and a release
  branch run everything. The command's answer goes to a file first, so the step fails when the command fails;
  `two-reviewers`' older step pipes into `tee`, which would hide that, and step 5 replaces it.
- **On `documents=true`** `rest` runs "The root laws, for a change to documents only" in place of "Check, test and
  build", and the other jobs skip their work. Every condition skips on `documents != 'true'`, so a step is skipped
  only by an answer that says so; an answer that is missing runs it.
- **`run=false` is not acted on yet**: a code change still runs every job. That is step 5, after this is seen on CI.
- `web`, the proofs and `reason` now fetch the whole history, which the comparison needs.

Checked: `bun run check`, 134 of 134 tasks; `bun run beep check laws` here, 44 root laws passed; the fallow audit
against main shows no duplication, after the three check commands were given one reading of the change and of the
workspaces (`CheckChange.task.ts`). Not seen on CI:
this pull request changes `ci.yml`, which is on the always-run list, so its own run runs everything. The first
documents-only pull request after it merges is where the skip is seen.

**Seen on CI, 2026-11-29**, on pull request #198, which changes this file only
([run 46303680548](https://github.com/kriegcloud/inventory-import/actions/runs/46303680548)):

| Job | What ran | Time |
| --- | --- | --- |
| `rest` | "The root laws, for a change to documents only"; "Check, test and build" skipped | 2 min 15 s |
| `web`, `slow`, the proofs' three parts, `reason` | "What the change is" only; each work step skipped | 22 to 27 s each |
| "Check, test and build", "Proofs and search of the model" (the required two) | green | 4 s each |
| Preview, Fallow audit | ran in full, as step 6 was not on main | 1 min 3 s, 51 s |

SPEC asked for under 2 minutes, and the run's longest job took 2 min 15 s. On #204's run the root laws were 109 s of
`rest`, about 50 commands one after another; checkout, setup and the install were about 17 s. Benjamin amended the
target to under 3 minutes on 2026-11-29
([decision](../../explorations/ideal-architecture/decisions/2026-11-29-change-classification-a-documents-only-run-ends-in-under-3-minutes.md));
running the root laws faster is step 12 of [ci-speed](../ci-speed/PLAN.md).

## Steps 5 and 6

On main since 2026-11-29, as pull request #197, merged after step 4's skip was seen (the table above). The pull
request that added this sentence changes this file only, so its own run is the first to show these two steps.

**Seen on CI, 2026-11-29**, on that pull request, #204 (runs
[46305908929](https://github.com/kriegcloud/inventory-import/actions/runs/46305908929) of CI,
[46305908865](https://github.com/kriegcloud/inventory-import/actions/runs/46305908865) of Deploy and
[46305909801](https://github.com/kriegcloud/inventory-import/actions/runs/46305909801) of Fallow), every job green:

| Job | What ran | Time |
| --- | --- | --- |
| Two reviewers on one draft | "What the change is"; "Two reviewers, one draft" skipped | 21 s |
| Preview | "What the change is"; the plan, its guard and the deploy skipped | 25 s |
| Fallow audit | "What the change is"; the audit and the security candidates skipped | 24 s |
| `rest` | the root laws alone, as on #198 | 2 min 12 s |

**A tooling change, read from another session's pull request**, #201, which changes files under
`packages/tooling/tool/cli` only ([run 46305016277](https://github.com/kriegcloud/inventory-import/actions/runs/46305016277),
green): `rest` and `slow` ran their work (the CLI has a `test:slow`), and `web`, the proofs' three parts, `reason`
and `two-reviewers` skipped theirs. That is what `check profile` says for one law of the CLI in its tests. Two
other pull requests, #203 and #178, ran every job in the same hour; what each changed was not read.

A change to `@inventory/ui` alone and a red part with a `goals/` change were not seen then; "Step 7" below has
both.

- **`web`, `slow`, the proofs' three parts and `reason`** skip their work on `run != 'false'`, where step 4 had
  `documents != 'true'`. `run=false` covers both: documents only, and a code change that reaches nothing the job
  runs. `rest` is unchanged: it runs on every code change.
- **`two-reviewers` asks `check profile two-reviewers`** on a pull request, and no workflow asks `check affects`
  any more; the command stays. Three things change with it. Its condition was `run == 'true'`, which skipped on a
  missing answer; it is now `run != 'false'`, which runs. A push no longer compares with the commit before it: it
  always runs, as every job does on main. And a document a reached workspace's task reads now runs it:
  `docs/verify.md` is an input of `@inventory/catalog-domain`'s tasks, so a change to it runs the journey, where
  `check affects` skipped it (a test holds both).
- **The preview** (`deploy.yml`) asks `check profile preview` and skips the plan, the plan's guard and the deploy on
  `run=false`. **The fallow audit** (`fallow.yml`) asks `check profile fallow` and skips the audit and the security
  candidates; its rule is every code change, so it skips on documents only. Both write the profile's sentence to
  the run's summary. The preview's job now fetches the whole history.
- **Removing a preview is unchanged**: it runs when the pull request closes, for a stage that was never deployed
  too. That already happens today for each pull request whose preview failed; not looked at further.

Checked: the tests of `CheckProfile` and `CheckAffects` on this repository's own graph (the two reviewers run on the
review, the import store, a migration, sign-in and `@beep/types`, not on the ontology; each workflow asks for its
job and no step runs on `== 'true'`), and `bun run check`. Not seen on CI, for the reason in "Blocker".

## Step 7

The goal is closed: every line of SPEC's acceptance is read from a run. Each sentence in quotes is what
`check profile` printed in that job.

| SPEC asks | Read from | What the run shows |
| --- | --- | --- |
| A `goals/` change runs the root laws only | #198 ([46303680548](https://github.com/kriegcloud/inventory-import/actions/runs/46303680548)) and #204 ([46305908929](https://github.com/kriegcloud/inventory-import/actions/runs/46305908929)) | "Step 4" and "Steps 5 and 6" above: both gates green, no package task in `rest`, 2 min 15 s and 2 min 12 s |
| One file of `@inventory/ui` | #213, a probe ([46310050402](https://github.com/kriegcloud/inventory-import/actions/runs/46310050402)), green | the table below |
| One tooling law's source | #201 ([46305016277](https://github.com/kriegcloud/inventory-import/actions/runs/46305016277)) | "Steps 5 and 6" above |
| A change to `ci.yml` runs everything | #197 ([46302871815](https://github.com/kriegcloud/inventory-import/actions/runs/46302871815)), green | in `reason`: "runs: .github/workflows/ci.yml changed since f2930746, and a skip is decided by .github/workflows/." Every job ran its work |
| A push to main runs everything | the push of #204's merge, `9cb00fd4` ([46308622312](https://github.com/kriegcloud/inventory-import/actions/runs/46308622312)) | "What the change is" skipped in all eight jobs and each ran its work, after a merge that changed this file only. The run is red: `rest` failed on main's own `squash:check`, which #192 fixed |
| A red part still blocks a merge | #214, a probe ([46310087700](https://github.com/kriegcloud/inventory-import/actions/runs/46310087700)) | red on "Check, test and build", below |

**#213** changed one comment in `packages/ui/src/TextWidth.ts`. It was closed unmerged.

| Job | What the profile said | What ran | Time |
| --- | --- | --- | --- |
| `rest` | "runs: 1 changed file since 41d00524 holds code, and every code change runs it." | its work | 7 min 37 s |
| `web`, `slow`, `fold`, `two-reviewers`, the preview | "runs: 1 of 1 changed file since 41d00524 reach it, first packages/ui/src/TextWidth.ts (@inventory/ui)." | their work | 2 min 13 s, 8 min 14 s, 5 min 42 s, 1 min 7 s; the preview's not read |
| `reason` | "skips: none of 1 changed file since 41d00524 is in the 9 workspaces it reaches, nor read by a task of one." | the pin, Java, the jar and the reasoner skipped | 28 s |
| `prove`, `verify` | "skips: none of 1 changed file since 41d00524 is in the 11 workspaces it reaches, nor read by a task of one." | "Run this part" skipped | 26 s each |
| Fallow audit | "runs: 1 changed file since 41d00524 holds code, and every code change runs it." | the audit | not read |

So a change to `@inventory/ui` skips the reasoner, the proofs and the search, not the reasoner alone as this plan
said before the run.

**#214** made one assertion of `packages/ui/test/Json.test.ts` fail and added one line to this file. It was closed
unmerged. `rest` said "runs: 2 changed files since 41d00524 hold code, and every code change runs it.", ran
`@inventory/ui#test`, which failed on that assertion, and "Check, test and build" is red. "The root laws, for a
change to documents only" was skipped: the line under `goals/` did not make the change a documents-only one. `web`,
`slow`, `fold` and `two-reviewers` ran and passed, `reason`, `prove` and `verify` skipped their work, and "Proofs
and search of the model" is green. Before it, #178
([46307551593](https://github.com/kriegcloud/inventory-import/actions/runs/46307551593)) was red on the same gate with a
`goals/` file in its change, but it also changed `package.json`, so every job ran for that reason.

Left as it is: `rest`'s sentence on #214 says both files hold code, where one holds code and one is a document.
The answer is right; the count in the sentence is not.

## What the design left unchecked

- How long checkout and install take in each job when its work is skipped: about 20 s is read from
  `two-reviewers` on #164 (21 s), not from the others.
- Nothing here was run: the figures are from CI's records and from reading the workflows and the CLI.
