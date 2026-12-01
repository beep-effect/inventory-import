---
type: Decision
title: "the vendored kit passes every Effect rule: stage D ends"
date: 2026-11-30
state: answered
---

Raised by Benjamin on 2026-11-30, who found `JSON.parse` in
`packages/foundation/ui-system/ui/src/components/data-table/data-table-config.ts` and many native array, string and
`Object` methods beside it, and expected the type-check to refuse them. It did not. Every project in the repository
reports `globalJson`, `preferEffectArray`, `preferEffectString` and `preferEffectRecord` as errors: a probe file in
`packages/kernel` and one in `apps/inventory` each failed `tsrs`. The single gap was stage D: `@inventory/ui`'s own
`tsconfig.base.json` turned every rule off for `src/components/**` and `src/hooks/**`. With that override removed,
the kit showed 2,170 findings in 59 files: 1,517 `strictBooleanExpressions`, 388 `preferEffectArray`, 139
`preferEffectString`, 49 `unnecessaryArrowBlock`, 26 `preferEffectRecord`, 12 `globalJson`, 12 `globalDate`, 6
`globalTimers` and 21 of eight other rules. He was asked by dialog, with the recommended option first, and chose the
recommended option.

- Question: how far does the change go: every rule, the global and native-method rules only, or every rule in two
  pull requests?
- Answer: "Every rule, delete override (Recommended)". The kit extends the root profile with no exception. Its
  `tsconfig.base.json` and `strict-ceiling.json` are deleted, `beep-cli quality strict` leaves its `check`, and all
  2,170 findings are fixed in this change.
- Rationale: one profile for the whole repository, with no exception, as `docs/laws.md` already asks of every other
  package. Most of the kit has been edited locally already (the atoms move, house imports, the house-written files
  inside the vendored folders). Rejected: "Global/native rules only", which keeps an exception for the style rules,
  and "Every rule, in two PRs", which reaches the same end state with a narrowed override in between.
- Changes: the "ui-packages brief" decision of 2026-11-18, part (d) (stage D: "every rule off, permanently"). Also
  the 2026-11-29 decision that the vendored files keep their bodies except for two named changes: they now change
  wherever a rule requires it.
- Lands with: the pull request `fix: the vendored ui kit passes every Effect diagnostic`.
- Reverse: put the override back in a `tsconfig.base.json` of `@inventory/ui`.
