---
type: Plan
title: "kit-description, plan"
description: "Schema-first ComponentDescription contract, StatusPill proving slice on React, full @inventory/ui kit coverage, and goal closeout."
---

# Plan

The [specification](SPEC.md) gives the acceptance checks. The
[builder-runtime brief](../../explorations/builder-runtime/BRIEF.md) places `kit-description` after
[`app-sandbox`](../app-sandbox/SPEC.md) and [`ui-sdk-migration`](../ui-sdk-migration/SPEC.md), under React first while
`effect/ui` remains experimental.

| # | Step | Proof | Waits on | Status |
| --- | --- | --- | --- | --- |
| 1 | Design and implement the `ComponentDescription` Effect Schema (tokens, words, states, accessibility) and validation/conformance tests in a clean boundary. | `ComponentDescription` schema encode/decode, state/token/accessibility invariants, and conformance tests pass type-check and unit tests. | Nothing | done [contract](history/2026-12-15-description.md) |
| 2 | Proving slice: describe `StatusPill` (`packages/foundation/ui-system/ui/src/StatusPill.component.tsx`) with theme tokens (`Theme.data.ts`, `theme.css`) and existing word sets (`ReviewWords.data.ts`, `ImportWords.data.ts`), drawn by the React renderer. | React `StatusPill` renders identically across states, tokens, words, and accessibility attributes with regression tests passing. | 1 (`doc-migration` `@inventory/ui` clear) | done |
| 3 | Describe and wire React rendering for every remaining `@inventory/ui` kit component as `ui-sdk-migration` left them. | Full `@inventory/ui` component suite and accessibility assertions pass over `ComponentDescription` without coupling descriptions to React nodes. | 2 | done [React bindings](history/2026-12-15-react-kit.md) |
| 4 | Close the goal in its own pull request: update `SPEC.md` `status: done`, check every Acceptance box, add the closing note, merge through the gate, and confirm `bun run beep goals done kit-description`. | CI green and `bun run beep goals done kit-description` prints `goals/kit-description: complete`. | 1–3 | done |

## Closing note

[The schema](https://github.com/beep-effect/inventory-import/pull/1861) checks theme keys, localized words,
ordered states and accessible names without importing React. [The StatusPill description](https://github.com/beep-effect/inventory-import/pull/1881)
and [its React renderer](https://github.com/beep-effect/inventory-import/pull/1901) established parity for the
six tones and the words supplied by review and import screens.

[The rest of the kit](https://github.com/beep-effect/inventory-import/pull/1911) uses the same contract.
React binds theme utilities and selects the existing ui-sdk primitives. The primitives retain their keyboard
and focus behaviour. The [rendering tests](../../packages/foundation/ui-system/ui/test/KitParts.test.ts)
cover accessible names, mixed selection, expansion, pagination and class overrides. All 32 checks in the hosted PR run
passed on the implementation head. The local checks used server rendering and focused tests. No browser
inspection was performed.

The second renderer remains deferred under the [React-first decision](../../explorations/builder-runtime/decisions/2026-12-09-the-description-and-react-first-and-effect-ui-when-stable.md).
