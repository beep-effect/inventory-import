---
type: Goal
title: Dual everywhere
description: "Every plain function given a name at module scope that takes two values or more is dual, its subject first, but a React hook: the widened dual:check holds it with a ledger that only falls, and the sweep takes the ledger to none and deletes it, with no change to what the code does."
status: active
from: explorations/ideal-architecture
---

# Dual everywhere

## Objective

`servedIn(edge, answer, dispose)` in `apps/inventory/src/server/App.layer.ts` passed `bun run check` without being
dual. `dual:check` read a plain helper only when one of its values was named `self`, `cause`, `error` or `input`, and
R3 read only named `Effect.fn` generators. Benjamin widened the rule on 2026-11-29 ([dual, widened](../../explorations/ideal-architecture/decisions/2026-11-29-dual-every-named-helper.md)):
every function given a name at module scope that takes two values or more is `dual`, whatever its values are called,
exported or not, tests and `packages/foundation/ui-system/ui` included, but a React hook. The law landed with a ledger
(`packages/tooling/tool/cli/ledgers/dual.json`, 983 places in 314 files). This goal sweeps them and deletes it.

## Non-goals

- Functions declared inside another function's body, callbacks handed to a call, and a `const` typed by a type of its
  own: the rule does not read them.
- Any change to what the code does. A rewrite reorders values and adds the two signatures; it does not change a body.

## Constraints

- The value a function acts on goes first. An optional or rest value becomes one required options value, so
  `dual(n, …)` stays exact. The house form is in [shapes.md](../../docs/standards/shapes.md), SH-3.
- The ledger only falls: `bun run beep laws lower` after each lane, never a raised number.
- A place that cannot be dual without changing what the code does is an exception named in the law's source, and
  adding one is Benjamin's decision.

## Acceptance

- [x] `docs/standards/shapes.md` SH-3 and `docs/laws.md` state the widened rule. `bun run docs:check` passes.
- [x] `bun run beep laws dual` reads plain functions at module scope, with a test in
      `packages/tooling/tool/cli/test/ShapeRules.test.ts` that refuses a broken case and passes the good ones.
- [x] `apps/inventory/src/server/App.layer.ts` holds no place.
- [x] `bun run beep laws places <package>` prints `0 places` for every package in [PLAN.md](PLAN.md).
- [x] `packages/tooling/tool/cli/ledgers/dual.json` is deleted and `dualPlainSpec.ledger` is `O.none()`;
      `bun run check:full` passes.

Reopened 2026-11-30 ([dual covers class statics](../../explorations/ideal-architecture/decisions/2026-11-30-dual-covers-class-statics.md)):
a class's static member that is a function of two values or more slipped past both readers.

- [x] `bun run beep laws dual` reads a static method and a static field holding a function, on a class at module
      scope, with a test in `packages/tooling/tool/cli/test/ShapeRules.test.ts` that refuses each broken case and
      passes the good ones (an instance method, a typed static field, a static of one value, `dual(…)`).
- [x] SH-3 in `docs/standards/shapes.md` and `docs/laws.md` name the static form. `bun run docs:check` passes.
- [x] `Csv.ts` and `Xlsx.ts` are module namespaces of dual functions
      ([format facades](../../explorations/ideal-architecture/decisions/2026-11-30-format-facades-are-module-namespaces.md)),
      imported as `import * as Csv` / `import * as Xlsx` everywhere.
- [x] `bun run dual:check` passes with no ledger and no new exception, in one pull request.

Reopened again 2026-11-30 ([dual covers every function but a hook](../../explorations/ideal-architecture/decisions/2026-11-30-dual-covers-every-function-but-a-hook.md)):
`Holds.left(registry, member, held)` in `packages/client/src/Api.atoms.ts`, the object `makeHolds` returns for it, and
the handlers declared inside React components slipped past every reader. Benjamin: "The only time a function or method
with 2 or more parameters shouldn't be dual is if that function is a react hook."

- [x] `bun run beep laws dual` reads a function type we declare with one signature (a member, a lone call or method
      signature, a type alias, a typed `const` or field), a function declared inside another, an own object's member
      and a class's instance member, with tests in `packages/tooling/tool/cli/test/ShapeRules.test.ts` that refuse each
      broken case and pass the free ones (a callback handed to a call, a library-typed object, a hook, a dual, one
      value, another library's augmented types).
- [x] SH-3 in `docs/standards/shapes.md` and `docs/laws.md` state the rule. `bun run docs:check` passes.
- [ ] The 457 places it found on 2026-11-30 (213 files) are dual, or name the library type that orders them, with no
      change to what the code does; `bun run dual:check` passes with no ledger and no new exception, in one pull
      request.

## Decisions

- [2026-11-29: dual, widened](../../explorations/ideal-architecture/decisions/2026-11-29-dual-every-named-helper.md)
- [2026-11-30: dual covers class statics](../../explorations/ideal-architecture/decisions/2026-11-30-dual-covers-class-statics.md)
- [2026-11-30: dual covers every function but a hook](../../explorations/ideal-architecture/decisions/2026-11-30-dual-covers-every-function-but-a-hook.md)
- [2026-11-30: format facades are module namespaces](../../explorations/ideal-architecture/decisions/2026-11-30-format-facades-are-module-namespaces.md)
- [2026-11-29: shape rules (R3)](../../explorations/ideal-architecture/DECISIONS.md)
