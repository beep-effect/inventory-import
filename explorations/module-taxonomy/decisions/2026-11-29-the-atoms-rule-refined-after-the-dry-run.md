---
type: Decision
title: "the atoms rule, refined: no atom is built outside an atoms or a runtime file; factories and registry Effects go to the runtime file"
date: 2026-11-29
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Laws/internal/atomBuildsCode.ts
  - packages/tooling/tool/cli/src/commands/Laws/Kinds.schema.ts
---

Raised by the dry run of the same day, which placed every UI file under the grammar
([research 08](../research/08-the-twelve-decisions-against-the-laws.md)). It found that "only a `.atoms.ts` or a
`.runtime.ts` file imports `effect/reactivity/Atom`" and "a write is always an atom" do not fit as worded: the
client, the review region and the form package export atom factories (`makeApiAtoms`, `makeModelAtoms`, `makeForms`)
and functions that answer an atom (`optimisticWrite`, `perKey`, `kept`); 17 component files import the module for a
type only, because a prop takes an atom; about 20 atoms of the screens are built through `perKey` or
`optimisticWrite` and never import the module; some of the 13 functions that take a registry are reads or Effects,
not writes; and a save turned into a write atom can be cut off when its component unmounts, which an earlier fix of
the atoms goal repaired once. Asked by dialog, the recommended option first. He chose the recommended option.

- Question: how should the atoms rule read?
- Answer: "Refined: built only there, with a runtime file (Recommended)": no atom is built outside a `.atoms.ts` or
  a `.runtime.ts` file; importing the module for a type is allowed anywhere. A `.atoms.ts` exports atoms, write
  atoms and functions that answer an atom. A factory that makes a whole kit of atoms, and an Effect that works
  through the registry, go to the `.runtime.ts` beside it. A function that takes the registry becomes a write atom
  only where a test shows the save still finishes after its component is gone; otherwise it stays an Effect in the
  runtime file. A type may be exported from any file.
- Rationale: the rule keeps what it was for (state has one home, a component builds none) without rewriting the
  client's factories or risking what a person typed. Rejected: "As decided: atoms and write atoms only" (the
  factories are rewritten and every save must be proven); "Atoms files may export functions too" (the file stays
  the bag the census found).
- Refines: [atoms are built only in an atoms file](2026-11-29-atoms-are-built-only-in-an-atoms-file.md) (what the
  law reads) and [how an atom is named](2026-11-29-how-an-atom-is-named.md) (its sentence "a write is always an
  atom").
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/SPEC.md).
- Reverse: restore the two sentences as first written.
