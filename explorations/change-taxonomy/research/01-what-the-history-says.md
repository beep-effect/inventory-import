---
type: Research
title: "What the history says: commits, pull requests, labels and CI jobs as they are"
description: "A census of main on 2026-12-04 (3,680 commits, 1,109 pull-request merges, 15 labels, 33 CI jobs) and what beep-effect's ten-minute-certainty work teaches about classifying a change."
---

# What the history says

Counted on 2026-12-04 from `origin/main` at `bde4b2ac8`, with `git log` and `gh`. Every number below can be
re-counted with the command beside it; none was edited by hand.

## How a change reaches main

The merge queue lands every pull request as a **merge commit** (`git log --first-parent` shows two parents on each of
the last 30). So the branch's own commits stay on `main` and are part of the permanent history, not squashed away.
The repository allows all three merge methods; only merge commits are used.

- 1,109 merge commits read `Merge pull request #N from beep-effect/<branch>` with the pull request's title as the
  body: the first-parent chain is already one record a pull request, but a thin one.
- 1,000 more merges are `Merge remote-tracking branch 'origin/main' into <branch>` or `Merge branch ...`: an agent
  catching up with `main`. They carry no information and sit inside the history a reader walks.

Consequence: a rule on commit messages binds every branch commit, because every branch commit is kept. Squash-only
designs (one ingestible record a pull request, branch commits disposable) need a change of merge method first.

## Commits

`git log --no-merges --format=%s origin/main` gives 3,680 commits.

| Type | Count | Type | Count |
| --- | ---: | --- | ---: |
| docs | 977 | chore | 188 |
| fix | 780 | style | 29 |
| refactor | 765 | ci | 26 |
| feat | 553 | build | 12 |
| test | 309 | wip | 10 |
| perf | 8 | revert, merge | 1 each |

- 99.4% follow `type(scope): subject`; 21 do not (plain sentences such as "Load the progress cleanup when sign-out is
  requested").
- **182 distinct scopes**, 48 used once. 1,321 commits (36%) have no scope. The top of the list mixes five kinds of
  thing in one field: packages (`catalog-web`, `catalog-domain`), folders (`scratchpad`, `docs`, `goals`), packet and
  goal slugs (`drizzle`, `ui-grammar`, `reference-grade`), concepts (`review`, `laws`, `form`) and synonyms of one
  another (`cli`, `repo-cli`, `tool`, `tooling`).
- `docs` is the most common type (27%): the packets, decisions and plans. Today nothing tells a reader whether a
  `docs` commit is a decision answered, a plan step ticked, a JSDoc block or a README.
- No `!` breaking-change marker in 3,680 commits, though contracts and schemas changed often.
- 2,130 subjects (58%) are longer than 72 characters: the house style writes the subject as a full sentence.
- Trailers: `Co-Authored-By` on 3,322 commits. Everything else is rare and free-form (`Checked:` 24, `Tests:` 19,
  `Lane:` 11, `Ledgers:` 6). No commit names the goal step it advances or the decision it enacts, though both exist as
  files.
- No `commit-msg` hook. `lefthook.yml` has `pre-push` only.

## Pull requests

`gh pr list --state all` and the last 60 titles.

- Titles copy the commit grammar (`feat(catalog-web): an import started before the model says to load the file
  again`). Trials are marked in prose: `trial (do not merge): feat(items): ...`.
- Head branches carry the goal and step: `drizzle/step-16-reader`, `check-footprint/step-2-hook-cleanup`,
  `alchemy-domain-uptake/web-19-review-is-modeled`. Others are free (`@slop/12-5-26`, `hold-check`, `fix/...`).
- Bodies end with a provenance footer naming the session; nothing machine-readable says which goal step, decision or
  earlier pull request the work relates to.

## Labels

`gh label list` gives 15. Nine are GitHub's defaults (`bug`, `enhancement`, `documentation`, ...), essentially unused.
Five are workflow state, written by people or the gate: `hold`, `queue-when-green`, `queue-stopped`, `sweep`,
`proofs-nightly`. One is `accessibility`. No label says what a pull request changed, which contexts it touched or
which checks it needed.

## CI jobs

Six workflows, 33 jobs. Job **ids** are short machine words (`rest`, `laws`, `web`, `slow`, `check`, `model`,
`proofs`, `reason`); job **names** are English sentences in the house voice:

| Workflow | Job id | Name |
| --- | --- | --- |
| CI | `check` | Check, test and build (required) |
| CI | `proofs` | Proofs and search of the model (required) |
| CI | `web` | Check and test the catalog's screens |
| CI | `rest`, `laws`, `slow`, `model` | from a matrix (`The root laws`, `The documentation laws`, `The app's slow tests, the first half`, ...) |
| CI | `reason` | The reasoner on the vocabulary |
| Proofs, every night | `mutants` | Every mutant of the model but the slow one, nothing replayed |
| Deploy | `preview`, `staging`, `production` | Preview, Staging, Production |
| Fallow | `mutation` | Fallow mutation sample, `${{ matrix.package }}` |
| Pull request hold | `not-held` | Not held |

The required contexts are the two names `Check, test and build` and `Proofs and search of the model`. A required
context is matched by its name, so renaming a required job is a ruleset change too. Nothing in a name says which lane,
which packages or which change class the job serves; a reader of a check run cannot tell `web` and `model` apart from
the name without the workflow file.

## What beep-effect learned

`~/YeeBois/projects/beep-effect`, packets read on 2026-12-04: `explorations/ten-minute-certainty`,
`explorations/beep-ci-operational-ontology`, `goals/time-to-certainty`, `goals/route-soundness-repair`.

- **The KPI is time to certainty**: push to every required check green, p95 under ten minutes, beside runner-minutes.
  The lever is running only what a change can affect, cheapest precise check first.
- **Classification is by path, in code.** `CiChangeProfile` (`packages/tooling/tool/cli/src/commands/Ci/CiOperational.schemas.ts`)
  holds `goalsOnly`, `docsOnly`, per-lane relevance; seven path classifiers decide it.
- **The classifiers were unsound** (route-soundness-repair, ROUT-03): files under `goals/` that tests read counted as
  docs-only, so code lanes were skipped for changes that could break them; 127 of 200 test tasks did not key on a
  setup file they imported. The repair is a consumer registry and one versioned RoutePlan, with a differential test
  across the classifiers. **Lesson for this packet: a change class must be derived from the diff and its consumers,
  never trusted from what the author wrote, and an unowned path means "run everything".**
- **"Publish predicts; hosted proves."** Narrowing locally is allowed only where hosted CI stays authoritative, so a
  wrong skip costs one red run, never a stale green on `main`.
- The ontology packet formalised CI semantics as a T-Box with a runtime projection; the change event ledger was
  backfilled from history. A commit and pull-request taxonomy here is the instance data such a ledger needs.

## What this means for the packet

1. The commit message is permanent for every branch commit, so enforcement belongs at `commit-msg` and again in CI
   over the pull request's range, unless the merge method changes.
2. The scope field is overloaded. It answers "where" (package), "what kind" (decision, law, schema) and "why"
   (which goal) at once. A taxonomy that feeds a check selector needs those as separate fields.
3. Labels and CI job names carry no classification today, so there is nothing to migrate: they can be designed.
4. The repository already has the graph the taxonomy should point into: workspace packages, packet slugs, goal steps
   (`goals/<slug>#N`) and decision files. The gap is that commits and pull requests do not reference it.
