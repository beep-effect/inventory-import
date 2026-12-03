---
type: Goal
title: Change classification
description: A pull request runs only the checks its kind of change can fail. One that changes only documents runs the root laws and nothing else, and a code change skips the jobs it cannot reach through the dependency graph. Main still runs everything.
status: done
from: explorations/ideal-architecture
---

# Change classification

On 2026-11-29 Benjamin asked for beep-effect's way of running only the checks a kind of change needs to be looked at
and proposed for this repository, and settled it in four rounds of questions the same day. This goal has no brief:
it is opened by the decision "change classification, round two" in
[DECISIONS.md](../../explorations/ideal-architecture/DECISIONS.md). [PLAN.md](PLAN.md) has the steps.

## What was found

**beep-effect** calls it change classification. `beep ci change-profile` reads a pull request's diff and gives
`docs_only` and one relevant flag per lane, from a table of patterns; the jobs skip on those flags. A finer layer
under it (change atoms, footprints, refinements) enforces one rule and is not brought over. What is brought over is
its safety rules: an unreadable diff or an unknown path runs everything, a code-shaped file inside a documents
folder is code, a pull request cannot loosen its own rules, and main runs everything.

**Here**, measured on 2026-11-29 from `origin/main` at `5600f187`:

| Fact | Value |
| --- | --- |
| A pull request's run, end to end | 491 to 674 s over seven runs |
| Documents-only pull request #164 | 674 s; every job ran (fold 555 s, slow 521 s, rest 390 s, prove 307 s) |
| The last 60 merged pull requests | 14 documents only, 8 tooling only, 35 app or package code, 3 root configuration |
| The shared turbo cache | built, not active ([ci-speed](../ci-speed/PLAN.md), "Blocker") |
| Required checks | "Check, test and build" and "Proofs and search of the model", each a job that waits for its parts |
| Already here | `check changed` (local) and `check affects` (asked by one job, `two-reviewers`) |

## Objective

1. **A documents-only pull request runs every root law and no package task.** No job runs a package's `check`,
   `lint`, `test` or `build`, the web tests, the slow tests, the proofs or the reasoner.
2. **A code change skips the jobs it cannot reach.** `web`, `slow`, `prove`, `verify`, `fold` and `reason` each name
   their subject workspaces and run only when the diff reaches one through the dependency graph. `rest` runs on
   every code change.
3. **One answer, asked the same way everywhere.** `beep check profile <job>` is the one command a job asks. It, `check
   affects` and `check changed` read one always-run list and one documents table.
4. **The preview deploy and the fallow audit follow the profile**, and a run that skips one says why in one line.
5. **A skip is shown to be safe before it is enforced**: a replay over every merged pull request finds no job that
   would have been skipped and was red.

## Non-goals

- No classification of a push to main or to a release branch: each runs everything.
- No change to the two required gates. A job that skips its work still ends `success`; the gates never accept
  `skipped`.
- No change atoms, footprints or refinements (beep-effect's verification route).
- No prebuilt CLI binary and no classifier outside the CLI's packages (ci-speed's non-goal stands).
- No subset of the root laws for documents: all of them run.
- No change to the rules an agent follows locally: `bun run check:changed` before a commit, `bun run check` before a
  push.
- No check, law, test or proof removed or loosened.

## Constraints

- **A document** is a file under `docs/`, `goals/` or `explorations/`, or a markdown file at the root, that is not
  code-shaped (markdown only: a script, a manifest, a configuration or data file is code) and that no package task
  reads as an input. Markdown
  inside `packages/` and `apps/` is code. A path the table does not know is code.
- **A file a task names as an input outside its own workspace counts as that workspace's** (the CLI's tests read
  `.github/workflows/**`, the proofs read the vendored kit). The command reads this from every `turbo.json`.
- **The always-run list** holds what every install reads (today's `everyInstallReads`), the documents table, the
  classifier's own source, the workflows that ask it and every workspace manifest. A change to any gives the profile
  "everything".
- **Unreadable runs everything; a crash is red.** A diff, base commit or manifest that cannot be read gives
  "everything" with the reason printed. The command failing fails the job.
- **A skip follows only a successful answer that says so.** A step's condition reads `== 'false'` on the skip, never
  `!= 'true'` on the run.
- The classifier is a pure function over a schema, with the I/O in the command, as `CheckAffects.schema.ts` is. No
  inline script in a workflow beyond the one line that asks (pull request #160, `scripts:check`).
- Schema first, then the command, then the workflows; `bun run check` passes at every commit.

## Acceptance

- [x] `bun run beep check profile <job> <base>` prints the profile and ends with `run=true` or `run=false`, for each
      of `rest`, `web`, `slow`, `prove`, `verify`, `fold`, `reason`, `two-reviewers`, `preview` and `fallow`; its
      tests hold: an unknown path is code, a code-shaped file under `goals/` is code, a document a task reads is
      code, an unreadable diff is "everything", every job in the workflows is one the command knows.
- [x] A document a package task names as an input is code: the command reads every `turbo.json` when it is asked,
      and a test holds that `explorations/erp-ontology/DECISIONS.md` runs `reason` (PLAN, "Step 2", says why this
      replaced a regenerated list).
- [x] `check changed`, `check affects` and `check profile` import one always-run list and one documents table: `rg`
      finds each defined once. A change to only `.bun-version` plans every package in `check changed` (a test).
- [x] `bun run beep check replay` classifies every commit of every merged pull request and prints, for each job,
      how many runs it would have skipped and which of those were red; each one named is explained in PLAN ("Step
      3": 20 named, none caused by the change it would have been skipped for).
- [x] A pull request that changes one file under `goals/` runs the root laws only: its run shows both gates green,
      no package task in `rest`'s log, the other jobs' work skipped, no preview, and ends in under 3 minutes.
- [x] A pull request that changes one file of `@inventory/ui` runs `rest`, `web`, `slow` and `fold`, and skips
      `reason`; one that changes one tooling law's source skips `web`, `slow` and the proofs unless the graph says
      otherwise. Each read from a run and written in PLAN beside what the command said.
- [x] A pull request that changes the documents table, or `ci.yml`, runs everything.
- [x] A push to main runs everything: the run after a documents-only merge shows every job's work.
- [x] A red part still blocks a merge: a test branch with a failing package test and a `goals/` change is red on
      "Check, test and build".
- [x] `docs/commands.md` and `docs/standards/engineering.md` say what a pull request now runs, and ci-speed's SPEC
      points here from its non-goal.

## Decisions

Answered on 2026-11-29, in [the architecture's decisions](../../explorations/ideal-architecture/decisions/), four
files named `2026-11-29-change-classification-round-…`. In short:

1. ci-speed's non-goal is reversed: a pull request is classified and what it cannot fail is skipped.
2. The profile only, not beep-effect's atom route.
3. A job is relevant when the diff reaches its subjects through the dependency graph; one table says what a
   document is.
4. Documents only: every root law, no package task.
5. A document is defined strictly; anything unknown is code.
6. Every job but `rest` may skip on a code change.
7. Main always runs everything.
8. A change to the rules runs everything.
9. The preview and the fallow audit follow the profile.
10. A replay over merged history with no miss, then enforce.
11. Each job asks for itself and ends `success`; the gates are untouched.
12. Unreadable runs everything; a crash is red.
13. One shared table for the three commands; the local rules stay.

Opened from his request of 2026-11-29, the decision "change classification, round two". [Opening record](../../explorations/ideal-architecture/decisions/2026-11-29-change-classification-round-two-what-a-document-is-what-it.md).
