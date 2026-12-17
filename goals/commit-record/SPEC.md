---
type: Goal
title: "commit-record"
description: Every commit says where it changed in its scope and what kind of change it made in a Change-Class trailer derived from its paths; one beep command checks and pre-fills both, the merge commit carries the pull request's record, and the history answers queries by place, class and goal.
status: active
from: explorations/change-taxonomy
---

# `commit-record`

Benjamin asked on 2026-12-04 for a concept for every kind of change and every kind of pull request, so that the git
history is readable, searchable and queryable and can later feed a knowledge base and a change ontology
([capture](../../explorations/change-taxonomy/CAPTURE.md)). The [brief](../../explorations/change-taxonomy/BRIEF.md) is
signed ([decision](../../explorations/change-taxonomy/decisions/2026-12-05-the-change-taxonomy-brief-matches.md));
[PLAN.md](PLAN.md) has the steps.

## Objective

1. **One vocabulary.** The fifteen change classes, the path rules that derive them and the scope alias table live in
   one module, which `changes census` and every `commits` command read.
2. **A commit's message is checked.** `bun run beep commits check <range>` parses each message with commitlint's
   parser and checks its type, its scope (read through the alias table), its `Change-Class` trailer against the
   classes derived from its paths, and its `Advances:` trailer against the goal's plan.
3. **The trailers write themselves.** `bun run beep commits prepare` pre-fills `Change-Class:` from the staged paths
   and `Advances:` from a goal branch, from lefthook's `prepare-commit-msg` hook, and never refuses a commit.
4. **The pull request is the record.** `beep pr open` rolls the range's trailers into the body, and the reference workflow
   stores the record in a Git note on the merge commit.
5. **The history answers queries.** `bun run beep commits query` prints each commit's type, scope, classes,
   `Advances` and paths as JSON lines, old history read through the same table.

## Non-goals

- No `commitlint.config.ts` and no commitlint rule engine: only its parser.
- No rewrite of history and no check of commits a pull request did not add.
- No CI job renamed; job names wait for ci-plan step 3
  ([decision](../../explorations/change-taxonomy/decisions/2026-12-05-census-now-renames-after-ci-plan.md)).
- No change class that selects checks, and no label that gates: selection and marks are
  [check-selection](../check-selection/SPEC.md)'s.
- No `doc-comment` derived from hunks: the author adds it.

## Constraints

- **Commands only.** Every piece is an `effect/cli` command of the repository CLI; the hook calls one.
- **Report before enforce.** The check runs report-only in CI for a week of pull requests before it can fail one.
- **The alias table grows by decision.** A new alias is a decision file in the exploration, never a code edit alone.
- **Schema first.** `ChangeClass`, the trailers and a queried commit are schemas; the rules decode, never cast.

## Acceptance

- [x] `ChangeClass`, the path rules and the alias table are in one module, read by `changes census` and `commits`;
      `bun run beep changes census` prints the same numbers as research 04's "Read through the answers".
- [x] `bun run beep commits check origin/main..HEAD` reports each refused message with the rule and the fix, held by
      table tests of a wrong type, a kind-word scope, a goal-slug scope, a missing or wrong `Change-Class`, an added
      `doc-comment`, and an `Advances:` naming a step that does not exist.
- [x] A commit made in a fresh worktree has `Change-Class:` pre-filled from its staged paths, and on a branch
      `<goal>/...` an `Advances:` naming that goal.
- [x] The check runs on every pull request, report-only, and its week of reports is written in PLAN before it
      enforces.
- [ ] A merged pull request's merge commit carries its range's trailers, read with
      `git log -1 --format='%(trailers)'`; or, if the merge queue drops them, Benjamin's choice of record is a
      decision and that record is read instead.
- [x] `bun run beep commits query --class schema --since <date>` lists the matching commits as JSON lines, old and
      new.
- [x] `docs/commands.md` and the commit rule in `CLAUDE.md` say what a message holds.

## Decisions

Answered by Benjamin by dialog, in [the exploration's decisions](../../explorations/change-taxonomy/decisions/):

- [What checks a commit message](../../explorations/change-taxonomy/decisions/2026-12-04-the-commit-check-is-a-beep-command.md)
- [Scope says where; a trailer says what kind](../../explorations/change-taxonomy/decisions/2026-12-04-scope-says-where-a-trailer-says-what-kind.md)
- [Labels are computed marks](../../explorations/change-taxonomy/decisions/2026-12-04-labels-are-computed-marks.md)
- [The merge commit is the record](../../explorations/change-taxonomy/decisions/2026-12-04-the-merge-commit-is-the-record.md)
- [Change-Class is pre-filled from paths](../../explorations/change-taxonomy/decisions/2026-12-05-change-class-is-pre-filled-from-paths.md)
- [Doc comments are their own class](../../explorations/change-taxonomy/decisions/2026-12-05-doc-comments-are-their-own-class.md)
- [Scope aliases for synonyms](../../explorations/change-taxonomy/decisions/2026-12-05-scope-aliases-for-synonyms.md)
- [Fifteen change classes](../../explorations/change-taxonomy/decisions/2026-12-05-fifteen-change-classes.md)
- [The brief matches](../../explorations/change-taxonomy/decisions/2026-12-05-the-change-taxonomy-brief-matches.md)
- [Merge records in Git notes](../../explorations/change-taxonomy/decisions/2026-12-16-merge-queue-record-lives-in-git-notes.md)
- [Enforcement on new pull requests](../../explorations/change-taxonomy/decisions/2026-12-16-enforce-commit-records-on-new-pull-requests.md)
