---
type: Decision
title: "perKey is the one way to key an atom"
date: 2026-11-29
state: answered
governs:
  - packages/foundation/browser/browser/src/PerKey.runtime.ts#perKey
  - packages/tooling/tool/cli/src/commands/Laws/internal/atomBuildsCode.ts
---

Left open by [how an atom is named](2026-11-29-how-an-atom-is-named.md) until the code was read. Read in the dry run
of the same day ([research 06](../research/06-the-client-access-web-form-and-the-app-placed.md)): effect's
`Atom.family` keeps each entry through a weak reference, so an entry nothing holds can be collected and is made anew
on the next read; the client's `perKey` keeps every entry in a map for the life of the page. The client relies on
that: holds kept for five minutes, comparisons by reference, and a comment that records kept reads found empty
"after 35 s away". `perKey` is used 55 times, `Atom.family` 13. Asked by dialog, the recommended option first. He
chose the recommended option.

- Question: which is the one way to key an atom?
- Answer: "perKey, the one that keeps (Recommended)": `perKey` is the one way and moves to the new foundation
  package for browser code, so the kit and the review region can use it; the 13 `Atom.family` calls become `perKey`.
  The law refuses `Atom.family` outside that package.
- Rationale: a keyed atom's state never disappears while the page is open, which is how 55 of the 68 behave today
  and what the person's kept decisions rest on. Signing out reloads the page, so the entries live for one person.
  Rejected: "Atom.family, the library's own" (55 atoms change how long they live, and one missed loses what the
  person kept after a pause); "Both, by what the entry must do" (a reader must know which one a keyed atom uses).
- Cost said before he chose: entries are never freed during a long session.
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/SPEC.md).
- Reverse: allow `Atom.family` again where an entry may be collected.
