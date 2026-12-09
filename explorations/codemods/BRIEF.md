---
type: Brief
title: Brief
description: The first goal folds four edit hooks into one that parses a file once and applies the safe syntax fixes; later goals add the fixes that need types, the reviewed sweeps, one parse for every law and upgrade codemods.
---

# Brief

Signed. Benjamin said [it matches](decisions/2026-12-05-the-codemods-brief-matches.md) on 2026-12-05, with two answers
written in: [the appetite](decisions/2026-12-05-the-first-goal-is-about-a-week-of-lanes.md) and
[the hook's record](decisions/2026-12-05-the-hook-records-counts-in-a-local-file.md).

## Problem

The repository holds its rules as 98 `bun run beep laws` commands. The census classed 89 of them as rules: 24 can be
repaired by a command with no change of behaviour, and 8 of those have such a repair
([research 01](research/01-law-census.md#1-totals)). For the rest, a law refuses and whoever wrote the code, most
often an agent, reads the refusal and repairs it by hand, at every edit that breaks it.

The edit hook is where an agent meets most refusals, and it repairs nothing. One edit starts five processes
(`laws format-hook`, `hook defaults`, `hook shapes`, `hook idioms`, `hook schema-idiom`), which parse the file at
least twice; even the three import repairs that exist do not run there
([research 02](research/02-engines-and-costs.md#4-the-edit-hook)).

The ledgers hold what is still broken: 611 places for `test-asserts`, 64 for `test-bodies`, 37 for
`option-identity`, and more ([research 01](research/01-law-census.md#2-the-shortlist)). Each was left for hand work.

The checks are slow for reasons a fix does not touch: the root laws' job has a median of 7 min 42 s in CI, and a few
heavy laws make most of it ([research 02](research/02-engines-and-costs.md#3-what-the-checks-cost-today)). That is a
later goal here.

How often each law refuses is not known. The hooks leave no record, and 16 of 20 sampled CI failures were one red
`main`. The ranking below rests on ledger sizes and on reading each rule.

## Appetite

Small: about a week of lanes for the first goal. The applier, the hook and the seven fixes land as separate small
pull requests, one sweep at a time. If folding the hooks proves harder than a week, the fixes ship in `lint:fix`
first and the fold is cut to its own goal
([the appetite](decisions/2026-12-05-the-first-goal-is-about-a-week-of-lanes.md)). The later goals have no appetite yet.

## Sketch

The decisions are in [decisions/](decisions/); each part below names its own.

**Two tiers.** A safe fix keeps behaviour, is decided from syntax or types alone, and changes nothing when run a
second time; it is applied unasked. A rewrite that changes behaviour, even the way its rule asks, or that needs a
choice is a reviewed codemod and runs only as a sweep pull request
([two tiers](decisions/2026-12-05-a-fix-is-safe-or-reviewed.md),
[any change is reviewed](decisions/2026-12-05-a-rewrite-that-changes-behaviour-is-reviewed.md),
[one sweep at a time](../../docs/standards/sweeps.md)).

**Where a fix is written.** On the laws' own harness: a law gains a `fix` beside the code that finds its places,
giving span edits. One shared applier takes every law's edits for a file, refuses edits that overlap, and oxfmt runs
once after ([the harness](decisions/2026-12-05-a-fix-is-written-on-the-laws-own-harness.md)). Each fix has a test
that a second run changes nothing.

**Where a fix runs.** Syntax fixes run in the edit hook and in `bun run lint:fix`. Fixes that need types run in
`lint:fix` and in sweeps, never in the hook. CI checks and writes nothing
([hook and lint:fix](decisions/2026-12-05-safe-fixes-run-in-the-edit-hook-and-lint-fix.md),
[type fixes](decisions/2026-12-05-type-dependent-fixes-stay-out-of-the-hook.md)).

**One hook.** `format-hook`, `hook defaults`, `hook shapes` and `hook idioms` become one command: read the file once,
parse once, apply the safe fixes, format, then report what the three laws still refuse from the same tree. It never
refuses on its own account and never fails: a fix that errs leaves the file as formatted
([one hook](decisions/2026-12-05-one-edit-hook-parses-once.md)).

**The first goal** ([the slice](decisions/2026-12-05-the-first-goal-is-one-hook-and-the-syntax-fixes.md)):

1. The applier and the one-parse runner for laws that have a fix.
2. The one hook, carrying the three import repairs that exist (`imports`, `sort-imports`, `type-imports`).
3. New syntax fixes, each with its sweep emptying its ledger: `option-identity`, `test-bodies`, `props-types`, the
   `None` shapes of `test-asserts`, the Info of `reporting`, the spelling of `hazards`, the comment form of
   `module-headers`.
4. `lint:fix` runs every safe fix over the changed files.
5. The hook appends one line a call to a git-ignored file: for each law, how many places it fixed and how many it
   refused, with no code and no path
   ([the record](decisions/2026-12-05-the-hook-records-counts-in-a-local-file.md)).

**Later goals**, in order:

- The fixes that need types, in `lint:fix`: `fn-return`, `schema-types`, `service-shape`, `readonly` for owned code
  (the vendored components leave its reach and its ledger of 1,129 goes:
  [the decision](decisions/2026-12-05-readonly-leaves-the-vendored-components.md)), and the safe parts of `dual`,
  `empty-checks`, `native-arrays` and `tags`.
- The reviewed sweeps: `test-asserts` yielding the value
  ([the form](decisions/2026-12-05-the-test-asserts-sweep-yields-the-value.md)), `cause-string`,
  `direction-classes`, the Warn of `reporting`, `provenance`, `plural-helpers`.
- One parse a file for every law, measured against the 418 s record
  ([its own goal](decisions/2026-12-05-one-parse-for-every-law-is-its-own-later-goal.md)).
- Upgrade codemods, written when a re-pin needs one
  ([a later slice](decisions/2026-12-05-upgrade-codemods-are-a-later-slice.md)).

## Rabbit holes

- **The hook's time is not measured**, and the workstation's compute limit forbids measuring it now. The first goal
  measures one hook call before and after; until then "about 1 s of CPU less an edit" is an estimate from the
  audit's figure for one CLI start.
- **Fixes that overlap.** Two laws may edit the same span. The applier refuses the overlap and the hook leaves the
  file as formatted; which fix wins is not designed.
- **A fix that fights the formatter or another fix** would edit on every run. The fixed-point test (parse again, run
  again, no edit) is what catches it.
- **The type program.** ts-morph reads types with TypeScript 6.0, and CI judges with TypeScript 7. The second goal
  must show a type fix's output passes CI's type-check, or find another reader of types.
- **`schema-idiom`** stays its own hook (a 5 s timeout, on `Edit|Write`); whether it folds in too is not decided.
- **Other harnesses.** Only `.claude/settings.json` names the hooks; an agent on another harness meets the safe
  fixes at `lint:fix`.

## No-gos

- No oxlint plugin rules and no ast-grep for these fixes.
- No fix written by CI, and no bot commit on a pull request.
- No reviewed codemod in the hook or in `lint:fix`.
- No type program in the hook.
- No sweep of the vendored components.
- No script file: every fix and codemod is a command ([commands only](../../docs/standards/commands-only.md)).

## Map

| Goal | What | Stands on |
| --- | --- | --- |
| `safe-fixes` (first) | The applier, the one-parse runner, the one hook, seven syntax fixes and their sweeps | `packages/tooling/tool/cli/src/commands/Laws/internal/listed.ts` (the harness), `FormatHook.task.ts`, the `Hook` and `Lint` commands, `EffectImports.check.ts`'s `--write`; the applier and each `fix` are NET-NEW |
| `typed-fixes` (later, when `safe-fixes` is done) | Type-dependent fixes in `lint:fix` | the applier; the type reader is NET-NEW |
| `reviewed-sweeps` (later, a sweep at a time) | One command for each reviewed codemod | `beep pr open --sweep`; each codemod NET-NEW |
| `one-parse-laws` (later, when the hook's runner is proven) | Every parsing law on one parse a file | `ReadOnce`, `CheckLaws.command.ts`, the runner from `safe-fixes` |
| `upgrade-codemods` (later, when a re-pin moves an API) | A rename table that refuses and rewrites | `DeprecatedApis.check.ts`; the table NET-NEW |

The first vertical slice of `safe-fixes`: the applier, and the one hook applying `imports --write` to the edited
file, seen in a real agent edit that writes `import { Option } from "effect"` and reads back the repaired line.
