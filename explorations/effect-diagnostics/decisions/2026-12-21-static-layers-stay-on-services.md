---
type: Decision
title: How should tsgo 0.79.0's noStaticLayerOnService be set?
date: 2026-12-21
state: answered
chose: benjamin
asked: dialog
options:
  - Off, as the sixth inactive
  - Error now, move all 244
  - Error later, through a goal
recommended: Off, as the sixth inactive
answer: Off, as the sixth inactive
governs:
  - packages/tooling/tool/cli/src/commands/Laws/EffectProjects.check.ts#inactive
  - tsconfig.base.json
---

## Question

`@effect/tsgo` 0.79.0 adds `noStaticLayerOnService`. On this repository it reports 244 layers in 142 files, each a
`static readonly layer` on a service class. That is the service shape `docs/building.md` prescribes. The rule has no
quick fix and ships off upstream. The configs law (`EffectProjects.check.ts`) makes every active rule an error unless
it is on the law's inactive list. How should this rule be set?

## Answer

I chose the recommended option. `noStaticLayerOnService` joins the five inactive rules and stays off. Services keep
their layers as static members. The other three new rules, `optionMatchToCombinator`,
`optionMatchBooleanToPredicate` and `emptySchemaStructInTool`, are errors like every other active rule.

## Rationale

The rule reports the documented service shape itself, not a mistake in it. Turning it on would move every layer to a
module-level export, change each `X.layer` caller and rewrite the service shape in `docs/building.md`. It would also
conflict with every open branch that touches a service. The other three rules have quick fixes, so they cost one
mechanical pass.

## Revisit

Reconsider if a bundle measurement shows a layer kept on a service class enlarging a Worker or browser bundle.
