---
type: Decision
title: "a capitalised function drawn as JSX is a component, whether or not its own body draws JSX"
date: 2026-11-30
state: answered
governs:
  - packages/tooling/tool/cli/test/UiComponents.test.ts
---

Met by step 6 of [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md). The finder the laws of names and props read
counted a component by JSX in its own body. Six capitalised functions are drawn as JSX but draw none themselves, so
no law read them: `ThemeProvider` (exported, with inline props) and `EventDate`, `ConfirmedDate`, `DecisionDate`,
`ActiveCell` and `LotTrackedCell` inside screens, each of which answers a formatted value or another helper's
result. Asked by dialog, the recommended option first. He chose the recommended option.

- Question: do they count as components?
- Answer: "Yes, they count (Recommended)": a capitalised function that is drawn as JSX in its file, or exported
  from a `.component.tsx`, is a component. The six join the ledgers: five as second components in screens,
  `ThemeProvider` for its inline props.
- Rationale: the laws have no unread way around them, the reason given for
  [a lazy screen constant](2026-11-30-a-lazy-screen-constant-is-a-second-component.md). Rejected: "No: JSX in its
  body only" (the six named in the finder's header as a known limit).
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md), step 6: the finder in `component-names` or
  `props-types`, whichever is built first.
- Reverse: narrow the finder to JSX in the body; six ledger lines go.
