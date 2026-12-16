---
type: Decision
title: "Bombadil specs are exempt from Effect source laws by file pattern"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Exempt Bombadil spec files by file pattern"
  - "Keep the spec in a git-ignored folder and record it only in the report"
  - "Hold it to the source laws and drop Bombadil"
recommended: "Exempt Bombadil spec files by file pattern"
answer: "Exempt Bombadil spec files by file pattern"
---

# Bombadil specs are exempt from Effect source laws by file pattern

I chose; the agent recommended the same.

## Question

Trial 2's Bombadil specification (`scratchpad/experiments/bombadil-import-screens/import-screens.bombadil.ts`) runs
inside Bombadil's own browser-page runtime, where `@antithesishq/bombadil` is bundled by the binary and Effect cannot
be imported. The repository's Effect source laws (`defaults`, `empty-checks`, `native-arrays`, `dual` and the
scratchpad's Effect type-check) therefore reject it. Should a Bombadil spec in the scratchpad be held to those laws?

## Answer

Exempt Bombadil specifications by a narrow file pattern (`*.bombadil.ts`):

- The Effect source laws (`packages/tooling/tool/cli/src/commands/Laws/internal/listed.ts` and `Sweep.check.ts`) do not
  read `*.bombadil.ts` files.
- The scratchpad's TypeScript project (`scratchpad/tsconfig.json` and its template in `ScratchFiles.data.ts`) excludes
  `**/*.bombadil.ts`.
- Fallow (`.fallowrc.jsonc`) ignores `scratchpad/experiments/**/*.bombadil.ts`.

The specification stays tracked in `scratchpad/experiments/bombadil-import-screens/` and passes CI cleanly.

## Rationale

The source laws assume Node/Bun code that can import `effect/Array`, `effect/Option`, `effect/String` and
`effect/Function`. Bombadil serializes its extractors and custom actions into the browser page and executes them in its
own runtime, where none of those modules exist. Using `*.bombadil.ts` rather than `*.spec.ts` keeps the exemption
narrow so Vitest or Playwright test files can never inherit it by accident.

## How to reverse

Delete the `isBombadilSpec` check in `listed.ts` and `Sweep.check.ts`, remove `**/*.bombadil.ts` from
`ScratchFiles.data.ts` and `scratchpad/tsconfig.json`, and remove the ignore entry from `.fallowrc.jsonc` once
Bombadil experiments are retired or moved out of the scratchpad.
