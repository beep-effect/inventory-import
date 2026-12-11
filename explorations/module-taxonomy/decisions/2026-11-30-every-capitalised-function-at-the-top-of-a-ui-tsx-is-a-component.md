---
type: Decision
title: "every capitalised function at the top of a UI .tsx is a component"
date: 2026-11-30
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Laws/internal/componentNamesCode.ts
  - packages/tooling/tool/cli/src/commands/Laws/internal/uiComponentsCode.ts
---

[A capitalised function drawn as JSX is a component](2026-11-30-a-capitalised-function-drawn-as-jsx-is-a-component.md)
gave the rule as "drawn as JSX in its file, or exported from a `.component.tsx`" and named six functions that join
the ledgers. Building `props-types` in step 6 of [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md) showed that
three of the six fit neither clause: `ThemeProvider` is exported from `Theme.tsx` and drawn only in the app, and
`ActiveCell` and `LotTrackedCell` are handed to the table as `cell: ActiveCell`, never drawn as JSX. Asked by dialog,
the recommended option first. He chose the recommended option.

- Question: which functions does the UI grammar's finder (`Laws/internal/uiComponentsCode.ts`) call a component?
- Answer: "Every capitalised function (Recommended)": every capitalised function at the top of a UI `.tsx` is a
  component, whatever its body draws. A helper that is no component is named in lower case. This replaces the words
  of the rule in the decision above; its answer, that the six count, stands. Inside another function the rule is as
  before: JSX in its body, or drawn as JSX in the file.
- Rationale: it is the one rule a person can apply by eye, and on 2026-11-30 it adds exactly the six and nothing
  else. Rejected: "Your words, plus two cases" (handed to a table as a `cell`, or exported from `Theme.tsx`: it
  reaches all six, but the finder carries two special cases, and a new way to hand a component over needs a third);
  "Your words only" (three of the six count, `ThemeProvider` leaves the props-types ledger, and `ActiveCell` and
  `LotTrackedCell` are never held to the component rules).
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md), step 6, the `props-types` pull request, which
  changes the finder; `component-names` reads it.
- Reverse: narrow the finder to the two clauses; `ThemeProvider`'s line leaves the props-types ledger.
