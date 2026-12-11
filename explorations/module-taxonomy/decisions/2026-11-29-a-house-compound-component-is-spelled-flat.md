---
type: Decision
title: "a house compound component is spelled flat, as shadcn writes it"
date: 2026-11-29
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Laws/internal/componentNamesCode.ts
  - packages/tooling/tool/cli/src/commands/Laws/Kinds.schema.ts
---

Raised by Benjamin's question of 2026-11-29: how the UI and client packages reach the consistency of the domain and
contract packages. He added that the compound component style of the shadcn components could help. Counted that day:
the 113 vendored files of `@inventory/ui` write their parts flat (`Dialog`, `DialogTitle`, named exports of
`dialog.tsx`); of the ten house `.component.tsx` files of the kit, `Skeletons.component.tsx` exports seven unrelated
components and `PageHeader.component.tsx` three (`LineSkeleton`, `PageHeader`, `Views`); no house or screen file
defines a namespaced compound. Asked by dialog, the recommended option first. He chose the recommended option.

- Question: which spelling do the parts of a house compound component take?
- Answer: "Flat, as shadcn (Recommended)": the root is named for the file's stem and each part is a named export
  that starts with it (`PageHeader`, `PageHeaderTitle`, `PageHeaderLine`, `PageHeaderActions`). Every component a
  `<Stem>.component.tsx` exports is named `<Stem>` or starts with `<Stem>`.
- Rationale: one spelling at every call site, since the vendored files keep theirs; the rule is one a law can read
  from a file's exported names; React's dev tools and error stacks show the name that was written. Rejected:
  "Namespace, as Radix" (`PageHeader.Title` read with `import * as`: a screen would show two spellings side by side
  unless the vendored files changed, and dev tools would show `Title`); "Both, as Radix exports" (two ways to write
  one thing in house code). The namespace read stays where a kind fixes the role names of every file (an event's
  `Event` and `evolve`, a command's `Command` and `decide`).
- Not asked, since a count settles it: the last word of a part is free. The parts of the vendored files use more
  than a hundred distinct last words (counted by a reading agent, not checked a second time), so a closed list
  would refuse the kit's own components.
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/SPEC.md).
- Reverse: export each part under its role name and read the file whole.
