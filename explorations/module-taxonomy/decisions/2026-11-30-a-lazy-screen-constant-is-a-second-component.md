---
type: Decision
title: "a lazyScreen constant in a screen is a second component, and is refused"
date: 2026-11-30
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Laws/internal/componentNamesCode.ts
  - packages/tooling/tool/cli/src/commands/Laws/internal/uiComponentsCode.ts
---

[A screen file holds one component](2026-11-29-a-screen-file-holds-one-component.md). Research 05's ruling R1 was
left open: two screens also hold module-level constants made with `lazyScreen(...)`, each a lazily loaded screen
(`ItemsPage.screen.tsx` two, `ImportPage.screen.tsx` three; the app's `App` and `Workspace` component files hold
five more). Asked by dialog for step 6 of [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md), the recommended
option first. He chose the recommended option.

- Question: is such a constant a second component in a screen?
- Answer: "Yes, it is refused (Recommended)": `lazyScreen` becomes a `LazyScreen` component that takes the screen
  as a prop, as research 05 proposed, so a screen file declares nothing but its one component. The five in the two
  screens start in the `component-names` ledger and change in catalog-web's step.
- Rationale: one screen, one component, with no unread way around the rule. Rejected: "No, it passes" (a lazy
  constant read as a reference to another file's component).
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md), step 6, `component-names`; the change of
  `lazyScreen` in step 12.
- Reverse: let the law pass a `lazyScreen` constant.
