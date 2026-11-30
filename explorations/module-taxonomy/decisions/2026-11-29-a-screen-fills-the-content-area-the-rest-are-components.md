---
type: Decision
title: "a screen fills the shell's content area; every other piece a slice renders is a component"
date: 2026-11-29
state: answered
---

Raised by Benjamin's question of 2026-11-29 on the consistency of the UI packages. Counted that day in
`packages/catalog/web` and `packages/access/web`: `.screen.tsx` names 15 files of six sorts, from 26 to 825 lines:
4 pages (`ImportPage`, `ItemsPage`, `People`, `SignIn`), 4 steps of the import (`UploadStep`, `MatchStep`,
`ReviewStep`, `ResultStep`), 3 list panels (`AuditEvents`, `ImportDecisions`, `PastImports`), 1 dialog
(`ItemEditor`), 1 popover (`TableAssistant`) and 2 alert strips (`KeptNotices`, `NewerVersion`). The registry does
not let the `web` layer hold `component`. Asked by dialog, the recommended option first. He chose the recommended
option.

- Question: what does `.screen.tsx` mean?
- Answer: "Screen fills the page; rest are components (Recommended)": a screen is what fills the shell's content
  area, a page or a step of a flow. The 8 pages and steps stay `.screen.tsx`; the other 7 become `.component.tsx`,
  and `component` joins the kinds a `web` package may hold. The levels are then token (`theme.css`), primitive (a
  vendored file of `ui/src/components`), component (a house `.component.tsx`, in the kit or in a slice), screen and
  shell. A slice's component may read its slice's atoms and a kit component cannot: `laws boundaries` holds that by
  package already.
- Rationale: no new word, and the ending tells a page from a piece of one. Rejected: "A new word for a slice piece"
  (`.section.tsx` or `.panel.tsx`: a new kind row, and a dialog or a popover would have to be called a section);
  "Keep `.screen.tsx` as it is" (the ending keeps covering a 26-line alert and an 825-line page).
- Changes: decision 26's row for `component` (the `web` layer joins its holders). A registry change is one batch per
  family (decision 17), so it lands with the rest of the UI rows.
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/SPEC.md).
- Reverse: rename the 7 files back and take `web` out of the row.
