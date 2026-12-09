---
type: Decision
title: "Five Effect diagnostics stay off"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Keep the five off"
  - "Turn on the 3 stability rules"
  - "Turn all five on"
recommended: "Keep the five off"
answer: "Keep the five off"
---

# Five Effect diagnostics stay off

## Question

`tsconfig.base.json` makes every Effect diagnostic of the pinned `@effect/tsgo` an error in every project, and
`bun run beep laws configs` refuses any other severity, except for five that are off: `apiStabilityLeak`,
`experimentalApiUsage` and `unstableApiUsage` (nothing here is published or states a stability; `docs/standards/internals.md`
E13), and `preferBarrelImport` and `preferNamespaceImport`. With `namespaceImportPackages` naming `effect`, the
namespace rule would refuse the named `pipe`, `flow`, `identity` and `dual` imports from `effect/Function` that
`docs/standards/effect-imports.md` allows. Is any of them turned on?

## Answer

Keep the five off. Every other diagnostic stays an error on every TypeScript file, held by the configs law.

Rejected: turn on the three stability rules; turn all five on. Reverse: set the rule to `error` in
`tsconfig.base.json` and remove its name from `inactive` in `EffectProjects.check.ts`.
