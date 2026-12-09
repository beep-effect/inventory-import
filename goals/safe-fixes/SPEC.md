---
type: Goal
title: "safe-fixes"
description: One edit hook in place of four that parses a file once and applies the safe syntax fixes, a shared applier for span edits, seven new fixes with the sweeps that empty their ledgers, and lint:fix running every safe fix.
status: active
from: explorations/codemods
---

# `safe-fixes`

Graduated from [the codemods exploration](../../explorations/codemods/README.md) on 2026-12-05, when Benjamin said
[the brief matches](../../explorations/codemods/decisions/2026-12-05-the-codemods-brief-matches.md). The sketch is
its [brief](../../explorations/codemods/BRIEF.md); the research is
[the census](../../explorations/codemods/research/01-law-census.md) and
[engines and costs](../../explorations/codemods/research/02-engines-and-costs.md). Benjamin started it on 2026-12-05.

## Objective

A law that can be repaired with no change of behaviour, from the syntax of one file, is repaired by a command and
not by whoever wrote the code. An agent's edit is parsed once by one hook, which applies those repairs, formats the
file and reports what still breaks a law. The same repairs run over the changed files in `bun run lint:fix`, and
each new one empties its ledger by a sweep.

## Non-goals

The brief's No-gos. In short: no fix that needs types (the goal `typed-fixes`, later); no reviewed codemod; no
oxlint plugin rule and no ast-grep; nothing written by CI; no move of the laws without a fix to one parse; no change
to what any law refuses.

## Constraints

- **A safe fix keeps behaviour**, is decided from one file's syntax, and changes nothing on a second run
  ([two tiers](../../explorations/codemods/decisions/2026-12-05-a-fix-is-safe-or-reviewed.md),
  [any change is reviewed](../../explorations/codemods/decisions/2026-12-05-a-rewrite-that-changes-behaviour-is-reviewed.md)).
- **A fix is a `fix` on the laws' own harness**, beside the code that finds its places, giving span edits to one
  shared applier ([the harness](../../explorations/codemods/decisions/2026-12-05-a-fix-is-written-on-the-laws-own-harness.md)).
- **The hook never refuses on its own account and never fails.** A fix that errs, or edits that overlap, leave the
  file as formatted ([one hook](../../explorations/codemods/decisions/2026-12-05-one-edit-hook-parses-once.md)).
- **A sweep follows [one sweep at a time](../../docs/standards/sweeps.md)**: the command lands first, the sweep is
  its output alone on fresh `main`.
- **Appetite: about a week of lanes.** If folding the hooks proves harder, the fixes ship in `lint:fix` first and the
  fold is cut to its own goal
  ([the appetite](../../explorations/codemods/decisions/2026-12-05-the-first-goal-is-about-a-week-of-lanes.md)).
- **This repository's own rules.** Schema, then service contract, then implementation; everything run is a command
  ([commands only](../../docs/standards/commands-only.md)).
- **The workstation's compute limit.** While it holds, hosted CI is the check and nothing is measured locally; the
  hook's timing in step 3 waits for Benjamin to lift it or is taken where measuring is allowed.

## Acceptance

- [x] One applier takes the span edits of every fix for a file, makes a rewrite that overlaps one already taken wait
  for the next pass ([the decision](../../explorations/codemods/decisions/2026-12-05-an-overlapping-rewrite-waits-for-the-next-pass.md)),
  and has a test for each.
- [x] Every fix has a test that a second run over its own output makes no edit.
- [x] `.claude/settings.json` names one hook command where it named `laws format-hook`, `hook defaults`,
  `hook shapes` and `hook idioms`; that command reads and parses the edited file once.
- [x] The time of one hook call is recorded before and after the fold, on the same file, with how it was measured.
- [x] Seen in a real agent edit: a file written with `import { Option } from "effect"` reads back with the import
  the law asks for, and the hook's message names what it repaired.
- [x] The hook applies `imports` ([`sort-imports` and `type-imports` stay with `lint:fix`](../../explorations/codemods/decisions/2026-12-09-the-hook-leaves-sort-imports-and-type-imports-to-lint-fix.md)) and the seven new fixes: `option-identity`,
  `test-bodies`, `props-types`, the `None` shapes and the guard shape of `test-asserts`
  ([the guard shape](../../explorations/codemods/decisions/2026-12-05-the-guard-shape-of-test-asserts-is-fixed-with-the-none-shapes.md)), the Info of `reporting`, the spelling of
  `hazards`, the comment form of `module-headers`.
- [x] `bun run lint:fix` applies every safe fix to the changed files, and with `--full` to every file.
- [ ] The ledgers of `option-identity` and `test-bodies` are empty on `main`, each by a pull request labelled
  `sweep`, `option-identity` no longer reading the vendored components
  ([the decision](../../explorations/codemods/decisions/2026-12-05-option-identity-leaves-the-vendored-components.md)); the other new fixes' ledgers hold only places their fix does not cover.
- [x] The hook appends one line a call to one file in the git common dir
  ([where](../../explorations/codemods/decisions/2026-12-05-the-hooks-record-is-one-file-in-the-git-common-dir.md)) with each law's count of places fixed and refused, and
  no code or path ([the record](../../explorations/codemods/decisions/2026-12-05-the-hook-records-counts-in-a-local-file.md)).
- [x] `docs/laws.md`, `docs/commands.md` and `docs/agents.md` say what the hook does and which laws repair.
- [ ] `bun run beep goals done safe-fixes` prints `goals/safe-fixes: complete`.
