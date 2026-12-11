---
type: Decision
title: "a .screen.tsx holds one component: the screen assembles, its pieces are components of the module"
date: 2026-11-29
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Laws/internal/componentNamesCode.ts
---

Raised by Benjamin's question of 2026-11-29 on the consistency of the UI packages. Counted that day by a pattern, not
by a parser: the 15 screens of the two slice web packages hold roughly 45 unexported local components beside the
screen itself; `ItemsPage.screen.tsx` is 825 lines with about 20 of them, `ReviewStep` 652 lines, `TableAssistant`
709, `UploadStep` 681. Asked by dialog, the recommended option first. He chose the recommended option.

- Question: what may a `.screen.tsx` file hold?
- Answer: "One component: the screen assembles (Recommended)": a `.screen.tsx` exports and declares one component,
  the screen, which places components and reads atoms. Its pieces become `.component.tsx` files in the same module
  folder, each a flat compound (`Items/ItemsTable.component.tsx` with `ItemsTable`, `ItemsTableToolbar`,
  `ItemsTableFilters`).
- Rationale: it is the domain's rule that an assembly file only lists, and a piece of a screen gets a name and a
  file a person can find. Rejected: "A sibling .parts.tsx file" (a bag by design, about 700 lines for the Items
  page, and a new kind); "Local components stay in the screen" (the 825-line files stay).
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/SPEC.md). About 45 local components move into roughly 15 to 20 files; behaviour does not change,
  and each move is looked at on screen.
- Reverse: move the components back into the screen's file.
