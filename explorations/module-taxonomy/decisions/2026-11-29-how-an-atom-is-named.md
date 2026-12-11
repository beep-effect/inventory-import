---
type: Decision
title: "how an atom is named: no suffix, a noun to read, a verb to write, Of for a keyed one, Scope for a scoped one"
date: 2026-11-29
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Laws/internal/atomNamesCode.ts
---

Raised by Benjamin's question of 2026-11-29 on the consistency of the UI packages. Counted that day: 232 of 243 atoms
have no suffix and 11 end in `Atom`; all 10 scoped atoms end in `Scope`; every one of the 25 setters taken with
`useAtomSet` is a bare verb; keyed atoms use three name forms (`noticesAt`, `draftOf`, bare names) and two
mechanisms (`Atom.family` 13 times, the client's `perKey` helper 55 times); a write is a function atom (20), a
writable atom (17) or a plain function that takes the registry (13). Asked by dialog, the recommended option first.
He chose the recommended option.

- Question: how is an atom named?
- Answer: "The practice most files follow, as a rule (Recommended)": no suffix, since the file's ending says it is
  an atom. A read is a noun (`notices`), a write an imperative verb (`dismissNotice`), a keyed atom ends in `Of`
  (`rowsOf(id)`), a scoped one in `Scope`. A write is always an atom, so the 13 functions that take a registry
  become write atoms, one at a time. There is one way to key an atom. The law reads the exported names of a
  `.atoms.ts` file.
- Rationale: it is what 232 of 243 already do, and it lets the law say "atoms only" of a `.atoms.ts` file. Rejected:
  "Every atom ends in Atom" (232 renames against 11, and the suffix repeats the file's ending); "Names as the rule,
  writes left as they are" (a `.atoms.ts` file then exports atoms and functions).
- Settled the same day: [perKey is the one way to key an atom](2026-11-29-perkey-is-the-one-way-to-key-an-atom.md).
- Refined the same day: a function that takes the registry becomes a write atom only where a test shows its save
  still finishes ([the atoms rule, refined](2026-11-29-the-atoms-rule-refined-after-the-dry-run.md)).
- Settles: what the atoms decision of the same day left open on writes.
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/SPEC.md).
- Reverse: drop the name rule from the law.
