---
type: Decision
title: "a table's cells that draw JSX are named components, and a data file names them"
date: 2026-11-30
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Laws/internal/uiHoldsCode.ts
---

Left open by the dry run (research 05, ruling R6) and met by step 6 of
[goals/ui-grammar](../../../goals/ui-grammar/PLAN.md). Columns are built in nine screens (`ItemsPage`, `PastImports`,
`People`, `AuditEvents`, `MatchStep`, `ImportDecisions`, `ResultStep`, and the app's `JobsReview` and `GridGallery`);
`ItemsPage` alone has 11 cell components, and 11 column atoms are built inside screens. A `.data.ts` or an
`.atoms.ts` cannot hold JSX, and the fast-refresh law refuses a `.tsx` that exports anything but components. Asked
by dialog, the recommended option first. He chose the recommended option.

- Question: how is a table written whose column cells draw JSX?
- Answer: "Named cell components (Recommended)": each cell is a named component in the module's `.component.tsx`
  (`ItemsTableNameCell`), a `.data.ts` names them in the column list, and the atom goes in a plain `.atoms.ts`. A
  kind keeps one extension.
- Rationale: no law needs an exception, and one pattern key opens a kind. Rejected: "A .tsx form of data and
  atoms" (`Items.data.tsx`: fast-refresh needs an exception, a kind gets two extensions, and no law names a cell).
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md): the laws of step 6 list today's columns in
  their ledgers; the cells move in steps 11 to 13.
- Reverse: allow a `.tsx` form of the two kinds in the registry and in fast-refresh.
