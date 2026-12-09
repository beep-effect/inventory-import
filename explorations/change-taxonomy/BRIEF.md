---
type: Brief
title: Brief
description: A commit says where it changed in its scope and what kind of change it made in a Change-Class trailer derived from its paths; one beep command checks and pre-fills both, and the history can be queried by place, class and goal.
---

# Brief

Signed. Benjamin said [it matches](decisions/2026-12-05-the-change-taxonomy-brief-matches.md) on 2026-12-05. It is
written from the answered decisions in [decisions](decisions/), and graduates to
[commit-record](../../goals/commit-record/SPEC.md).

## Problem

Benjamin wants the git history to be readable, searchable and queryable, with a concept for every kind of change, so
that it can feed a knowledge base and, later, a change ontology that picks the minimum checks ([capture](CAPTURE.md)).

The census of 4,920 commits ([report 04](research/04-change-class-census.md)) shows what is missing. 97% of headers
are conventional, but the header carries two things in one field. The scope names a place in 32% of commits; the rest
are synonyms, kinds of change and goal slugs. Read through the alias table Benjamin chose, 80% resolve, and 20% (647)
still name nothing. The type cannot say what kind of change a commit made: 65% of commits touch two path classes or
more, and 22% of `docs` commits change doc comments in source. Nothing checks a message today, and nothing records
a class.

## Appetite

Three pull requests of the repository CLI: the check, the pre-fill, and the query. No workflow job is renamed, and
no label gates anything.

## Sketch

1. **The vocabulary.** `ChangeClass` (fifteen values) and `PathClass.changeClass` are on the branch of
   [report 04](research/04-change-class-census.md#read-through-the-answers), as are the alias table (`placeOfScope`)
   and the class derivation (`changeClassesOf`). The goal moves them out of `commands/Changes/` into a
   `commands/Commits/` module that both `changes census` and `commits` read.
2. **`bun run beep commits check <range>`.** It parses each message with commitlint's parser (the decision
   [the commit check is a beep command](decisions/2026-12-04-the-commit-check-is-a-beep-command.md)), then checks:
   - the type is one of the conventional set;
   - the scope, read through the alias table, is a workspace, `scratch`, `repo` or a packet. A kind word or a goal
     slug is refused, with the trailer it belongs in named;
   - the `Change-Class` trailer holds the set derived from the commit's paths, plus `doc-comment` when the author
     adds it ([pre-filled from paths](decisions/2026-12-05-change-class-is-pre-filled-from-paths.md));
   - an `Advances:` trailer names a goal and, if it names one, a step that exists in that goal's `PLAN.md`.

   It reports first. It enforces in CI only after one week of reports reads clean, and only on the commits a pull
   request adds.
3. **The pre-fill.** `bun run beep commits prepare` writes `Change-Class:` from the staged paths, and `Advances:`
   from a branch named `<goal>/...`. It runs from lefthook's `prepare-commit-msg` hook and never refuses a commit.
   The author keeps the header and may add `doc-comment`.
4. **The record.** `bun run beep pr open` and the merge gate roll the trailers of a range up into the pull request's
   body. The merge commit carries them
   ([the merge commit is the record](decisions/2026-12-04-the-merge-commit-is-the-record.md)), and every commit
   stays.
5. **The query.** `bun run beep commits query` prints each commit's scope, type, classes, `Advances` and paths as
   JSON lines. It reads old history through the same alias table and derivation, so commits made before the check
   answer as well.

## Rabbit holes

- **GitHub's merge queue writes the merge commit.** Its message comes from the pull request's title and body,
  depending on the repository setting. Step 4 must confirm that the body reaches the commit before relying on it.
  If it does not, the record is the pull request body plus `git notes`, and that choice is Benjamin's.
- **`doc-comment` from hunks.** Telling a doc-only change in a `.ts` file from code needs the diff's lines. The goal
  lets the author add it and does not derive it. Deriving it is later.
- **The alias table grows by decision.** `auth` (132 commits) is the largest unresolved scope. Each new alias is a
  decision file and never an edit in code alone.
- **Breaking changes.** No commit uses `!`. What counts as breaking in a repository with no published packages is
  still an open question ([README](README.md#questions-not-yet-run)), and the check does not ask for it.

## No-gos

- No `commitlint.config.ts` and no commitlint rule engine: only the parser.
- No rewrite of history and no refused push over old commits.
- No CI job renamed. Job names wait for ci-plan step 3
  ([decision](decisions/2026-12-05-census-now-renames-after-ci-plan.md)).
- No change class that selects checks. Selection is [check-selection](../../goals/check-selection/SPEC.md)'s, and
  its marks are computed from ci-plan's plan
  ([labels are computed marks](decisions/2026-12-04-labels-are-computed-marks.md)).

## Map

| Part | Goal | Where it is today |
| --- | --- | --- |
| The vocabulary, the alias table, the derivation | `commit-record`, first slice | `commands/Changes/Changes.schema.ts`, `Changes.rules.ts` (this branch) |
| `commits check` | `commit-record`, first slice | NET-NEW; the header regex in `Changes.rules.ts`, the workspace list in `Changes.task.ts` |
| `commits prepare` and the hook | `commit-record` | NET-NEW; `lefthook.yml` has `pre-commit` and `pre-push` |
| The trailers in the pull request and the merge commit | `commit-record` | `commands/Pr/` (`pr open`, `pr merge`, `Provenance.rules.ts`) |
| `commits query` | `commit-record` | NET-NEW; `changes census` reads the same log |
| The marks a pull request carries | [check-selection](../../goals/check-selection/SPEC.md), step 2 | — |
| CI job names | later, when ci-plan step 3 is done | `.github/workflows/ci.yml` |
| `doc-comment` from hunks | later, when the check has run for a month | — |
