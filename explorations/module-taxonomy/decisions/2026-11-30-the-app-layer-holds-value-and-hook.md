---
type: Decision
title: "the app layer holds value and hook, as a slice's web package does"
date: 2026-11-30
state: answered
---

Left open by [the UI layers' batch of kinds](2026-11-29-the-ui-layers-batch-of-kinds.md) ("found by the dry run and
not asked yet") and met by step 2 of the goal, which writes the batch into the registry. Read on 2026-11-30: the
`app` layer (`apps/inventory/src/web`) holds neither `value` nor `hook`. It has five UI shapes (`Initials`,
`GallerySelection`, `JobQuestion`, `View`, `JobFilter`), and three files that export a `use...` function from inside
a screen or a component (`JobsReview.screen.tsx`, `ReviewGallery.screen.tsx`, `AppSidebar.component.tsx`). Asked by
dialog, the recommended option first. He chose the recommended option.

- Question: may the app layer hold `value` and `hook`?
- Answer: "Both: value and hook (Recommended)": the app's web folder follows the grammar of a slice. Its shapes
  become `values/<Name>.value.ts` and its hooks `<Stem>.hook.ts`, so a screen file there holds one component as
  everywhere else. Two holders join step 2's batch; no file moves until the app's own step.
- Rationale: one grammar, and no exception for two laws to name. Rejected: "Value only" (the three hooks stay
  exported from a screen or a component, an exception to
  [a screen file holds one component](2026-11-29-a-screen-file-holds-one-component.md)); "Neither" (the app's
  shapes stay `.schema.ts` and its hooks stay in screens, unlike the slices).
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md), step 2.
- Reverse: take `app` out of the two rows; the app's files of those endings are renamed back.
