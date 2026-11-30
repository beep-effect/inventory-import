---
type: Decision
title: "the review region and the app's web folder get module folders; the client and the kit stay flat"
date: 2026-11-29
state: answered
---

Raised by the decision of the same day that a slice's web package has module folders. Counted that day:
`packages/review` has 45 files, 35 of them under `internal/` in sub-folders that name a kind (`atoms/`, `schema/`) or
a subject (`draft/`, `region/`); `packages/client` has 18 flat files about six subjects; the kit has 20 house files
beside its 113 vendored ones; `apps/inventory/src/web` has 27 files in `lib/` (13 files of six endings),
`components/` and `pages/`. Asked by dialog, the recommended option first. He chose the recommended option.

- Question: which of the other UI packages get module folders?
- Answer: "Review and the app; client and kit flat (Recommended)": `packages/review` gets module folders (`Region/`,
  `Grid/`, `Queue/`, `Draft/`, `Kept/`, `SavedProgress/`) and so does the app's web folder (`Shell/`, `Activity/`,
  `Gallery/`). The app's `lib/`, `components/` and `pages/` go, because each says the kind a second time. The client
  and the kit's house files stay flat as the kernel is, each file carrying a kind. A package states its module
  folders in its `package.json`, so a law can refuse a stray one.
- Rationale: a folder earns its place where a package is about several things a reader looks for by name. Rejected:
  "Every UI package, the client too" (folders of two or three files, and every one of the client's 176 import lines
  gains a segment); "Only the slice web packages" (review becomes one folder of about 45 files).
- The folder names above are the sketch he was shown; the goal's census settles each.
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/SPEC.md).
- Reverse: move the files back to `src/` and drop the list from `package.json`.
