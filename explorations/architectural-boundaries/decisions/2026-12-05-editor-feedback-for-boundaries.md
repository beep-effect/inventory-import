---
type: Decision
title: "How a boundary violation reaches the editor, beside the law that owns it in CI"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Law in CI, generated Oxlint overrides in the editor"
  - "Keep the law alone"
  - "Law plus Fallow zones (resolver-aware)"
recommended: "Law in CI, generated Oxlint overrides in the editor"
answer: "Law in CI, generated Oxlint overrides in the editor"
---

# How a boundary violation reaches the editor, beside the law that owns it in CI

## Question

`laws boundaries` catches every boundary case, but it reports only in CI's root laws job, about a minute in, and
locally in 50 to 65 s. Oxlint's native rule, generated from the law's own table, shows a forbidden named import at
the import line in about a fifth of a second. It misses relative paths into another package, manifest-only
declarations, test-only dependencies and wildcard exports ([report 03](../research/03-generated-override.md)).
Should anything besides the law give an author earlier feedback, and with which tool?

## Options

- **Law in CI, generated Oxlint overrides in the editor** (recommended). The law stays the one authority. A write
  mode of the boundary command generates each package's `no-restricted-imports` group from `allowed`, the law
  refuses a stale override, and a trigger regenerates after a manifest edit. Cost: the generator, a merge into the
  twelve packages that already have a config, and a second CI message for the same named import. Gain: the
  common mistake is underlined as it is typed. The missed cases still fail in CI.
- **Keep the law alone.** Nothing new to maintain; every violation is found a minute into CI or by a local run of
  the law.
- **Law plus Fallow zones (resolver-aware).** Fallow zones resolved relative and renamed imports in
  [report 02](../research/02-boundary-checks.md). Cost: a second boundary description to keep in step with the
  law, a reversal of the [Fallow decision log](../../fallow/DECISIONS.md), which keeps its boundary rules off, and
  no editor diagnostic was shown for it in either trial.

## Answer

Benjamin chose "Law in CI, generated Oxlint overrides in the editor"; the agent recommended the same (dialog,
2026-12-05). The law stays the one authority over every boundary. The boundary command gains a write mode that
generates each package's restriction from `allowed`, the law refuses an override that is stale, and something
regenerates the overrides after a manifest edit. That work is the goal
[architectural-boundaries](../../../goals/architectural-boundaries/SPEC.md).

## Rationale

The recommendation buys most of the editor's value for the least new machinery: the rule is native, its time
cannot be measured, and its source is the law's own table, so there is one place to change what is forbidden. The
cases it misses need resolution or the manifest, and the law already does both.

## How to reverse it

Delete the generated groups and the write mode; the law is unchanged under every option.
