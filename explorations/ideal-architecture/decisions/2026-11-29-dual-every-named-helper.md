---
type: Decision
title: "Dual, widened: every named function of two values or more at module scope is dual, whatever it is called"
date: 2026-11-29
state: answered
reversal: "Drop the plain-function reader (plainHelpersNotDual) from dual:check in packages/tooling/tool/cli/src/commands/Laws/, delete its ledger and goals/dual-everywhere, and restore SH-3's wording to generators only."
governs:
  - packages/tooling/tool/cli/src/commands/Laws/internal/shapesCode.ts
  - packages/tooling/tool/cli/src/commands/Laws/ShapeRules.check.ts
---

Question: `servedIn(edge, answer, dispose)` in `apps/inventory/src/server/App.layer.ts` is not dual, and `bun run
check` passed it. Why, and how wide should the dual rule be?

Why it slipped: `dual:check` had two readers. The older one reads a helper only when one of its values is named
`self`, `cause`, `error` or `input`. R3 (shape rules, 2026-11-29) reads only named `Effect.fn` and `Effect.fnUntraced`
generators. A plain function whose values have other names was read by neither, by design: `shapesCode.ts` said
"which value a helper with none of those names acts on is not in its words, so such a helper is not read". On
2026-11-29 that gap held 1026 places in 331 files by a first rough count; the law, once written, counted 984 in 314.

Answers (three, each the agent's recommendation; "I chose; the agent recommended the same"):

1. **Scope.** Every function given a name at module scope (a `const` arrow or function expression, a function
   declaration), exported or not, that takes two values or more is `dual`, whatever its values are called. A function
   declared inside another function's body stays free, as a callback does.
2. **Carve-outs.** Only React hooks (a name `use` and a capital letter) are left out: a data-last hook would be
   called from the function it returns, which breaks the rules of hooks. Tests and `packages/ui` are in.
3. **Rollout.** The widened law lands with a per-file ledger that only falls. The first pull request fixes
   `App.layer.ts`. `goals/dual-everywhere` sweeps the rest package by package until the ledger is empty and deleted,
   as `goals/shape-rules` did.

What stays as it was: a `const` with a type of its own (`const f: Reducer = …`, `const m: XShape["m"] = …`) is typed
by that type, which sets its order, and is not read; a TypeScript `this` parameter is not a value; an optional or
rest value becomes one required options value so `dual(2, …)` stays exact.

Rejected: module scope plus inner functions (about 290 more closures over local state, where piping buys little);
exported functions only (servedIn is not exported, so it and most of the others would still slip through); leaving
out `packages/ui` (190 places) or tests (321 places) as well; sweeping all of it in one pull request (about 330
files, conflicting with every parallel session); refusing only new code (no count says when the work is done).
