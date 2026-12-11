---
type: Decision
title: "atoms are built only in a .atoms.ts file, and it exports atoms and the writes to them"
date: 2026-11-29
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Laws/internal/atomBuildsCode.ts
---

Raised by Benjamin's question of 2026-11-29 on the consistency of the UI packages. Counted that day: 123 of the 281
atoms of the UI packages are built outside a `.atoms.ts` file, mostly in screens (`ReviewStep.screen.tsx` builds 10
at the top of the file, `TableAssistant.screen.tsx` 12 and exports three of them); 22 of the 24 `.atoms.ts` files
also export what is not an atom (pure rules, schemas, error classes, hooks). Asked by dialog, the recommended option
first. He chose the recommended option.

- Question: where may reactive atoms be built, and what may a `.atoms.ts` file export?
- Answer: "Only in .atoms.ts, atoms only (Recommended)": a screen or a component reads atoms and builds none. A
  `.atoms.ts` file exports atoms and the writes to them, nothing else: pure code goes to a `.rules.ts`, a schema to a
  `.value.ts`. The law reads the imports: only a `.atoms.ts` or a `.runtime.ts` file imports
  `effect/reactivity/Atom`.
- Rationale: state has one home, and an atom at the top of a component's file, which every copy of that component
  shares, is seen for what it is. Rejected: "Unexported atoms allowed beside a component" (state keeps two homes);
  "No rule on where atoms are built" (the ending promises nothing a law can check).
- Refined the same day, after the dry run: the law reads where an atom is built, not who imports the module, and a
  factory or a registry Effect goes to the runtime file
  ([the atoms rule, refined](2026-11-29-the-atoms-rule-refined-after-the-dry-run.md)).
- Left open: whether a write is always a write atom or may be a function that takes the registry (13 of those
  today), and the names of atoms and of families.
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/SPEC.md). About 123 atoms move to a sibling file.
- Reverse: let a component's file import the module again.
