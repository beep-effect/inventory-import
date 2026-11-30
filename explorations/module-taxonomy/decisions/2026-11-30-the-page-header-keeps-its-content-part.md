---
type: Decision
title: "the page header keeps PageHeaderContent, and Views is a file of its own"
date: 2026-11-30
state: answered
---

Met by the pilot (step 4 of [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md)). Under
[a house compound component is spelled flat](2026-11-29-a-house-compound-component-is-spelled-flat.md) he was shown
the title, the line and the actions directly under `PageHeader`. As built, the title and the line share their block
through a part: `PageHeader > PageHeaderContent > (PageHeaderTitle, PageHeaderLine)`, then `PageHeaderActions`. Six
call sites write it. Asked by dialog with each form as code, the recommended option first. He chose the recommended
option.

- Question: keep the extra part?
- Answer: "Keep PageHeaderContent (Recommended)": as shadcn's `Item` writes it (`ItemContent` holding `ItemTitle`
  and `ItemDescription`, then `ItemActions`). With it stands the layout he was shown on 2026-11-29: `Views` and
  `ViewsSkeleton` in `Views.component.tsx`, not `PageHeaderViews` in the header's file as the dry run proposed.
- Rationale: one level more at each call site, and no part depends on how its siblings are written. Rejected: "The
  root places its children" (it sorts them by type and breaks without a word when the actions come through a
  fragment or another component); "Same shape, named PageHeaderText" (a house name where shadcn has one).
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md), step 4.
- Reverse: rename or drop the part in the kit and at its six call sites; the markup a person gets is the same.
