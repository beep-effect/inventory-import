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
| 1 | The schema: `ChangeProfile` (the job, `documentsOnly`, `run`, the first file that decided it, the reason when everything runs), the documents table and the one always-run list, in `commands/Check/`; `check affects` and `check changed` read the shared list | closes `check changed`'s gap; nothing on CI yet | nothing | done ("Step 1" below) |
| 2 | The pure classifier and `beep check profile <job> <base>`, each job's subjects in one table, the inputs a task reads outside its workspace counted as its own, with the tests in SPEC | the command every later step asks | step 1 | done ("Step 2" below) |
| 3 | `beep check replay`: every merged pull request classified and compared with its run's job results; the table written below | the evidence; no skip is enforced before it reads 0 | step 2 | todo |
| 4 | Documents only in `ci.yml`: `rest` runs the root laws alone, every other job skips its work | about 9 of 11 minutes on 14 of the last 60 pull requests | step 3 | todo |
| 5 | Per-job relevance in `ci.yml`: `web`, `slow`, `prove`, `verify`, `fold`, `reason`; `two-reviewers` moves from `check affects` to `check profile` | the jobs a tooling-only or one-package change cannot reach | step 4 seen on CI | todo |
| 6 | `deploy.yml`'s preview and `fallow.yml`'s audit ask the profile and say why they skipped | a deploy and an audit on documents-only pull requests | step 4 seen on CI | todo |
| 7 | The acceptance runs (a `goals/` change, a `@inventory/ui` change, a tooling change, a change to the table, a red part), the documents, and ci-speed's pointer | the goal's closing note | steps 5 and 6 | todo |

## Blocker

None. Step 4 on waits on pull request #160 (`goal/commands-only`) merging or on being rebased over it: it edits
`ci.yml` and refuses a `run:` block over five lines.

## Choices made along the way

- **Each job asks, and ends `success`.** The other shape, one classify job with an `if:` on the rest, was set aside
  because both required gates would have to tell a wanted `skipped` from an unwanted one.
- **`two-reviewers`' step is the pattern**: `check profile` is `check affects` with the documents rule and the
  job's subjects moved out of the workflow into the CLI.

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
base with 0000…, so the change could not be read", `run=true`, exit 0. A `packages/ui` file and one CLI law were
seen in tests on this repository's own graph only (`CheckProfile.test.ts`, "on this repository").

Checked: `bun run check` after main was merged in, 134 of 134 tasks, the CLI's tests among them. Its first run
had two CLI tests time out at 30 s (`OxlintReport.test.ts`, `Release.test.ts`); the second passed with no change.

## What the design left unchecked

- How long checkout and install take in each job when its work is skipped: about 20 s is read from
  `two-reviewers` on #164 (21 s), not from the others.
- Whether GitHub's API still holds job results for the oldest merged pull requests; the replay says how many it
  could read.
- Nothing here was run: the figures are from CI's records and from reading the workflows and the CLI.
