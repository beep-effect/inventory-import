---
type: Decision
title: "a name ends with its declaration's name, and is given once in the package"
date: 2026-12-03
state: answered
---

Raised by the proof round: the law's census of every owned workspace, the reach review and the blocks rewrite in
`scratchpad/experiments/identity/` each found that "a name equals its declaration" and "a name is given once in a
package" cannot both hold. 62 declarations in 28 groups repeat a name inside their package (the CLI 14 groups,
catalog-domain 10, catalog-host 3, ui 1), most of them state and command files read as a namespace: `class State`
in four `.state.ts` files (`ItemState.State`), `Outcome` in four command files, `Decided` three times. He was asked
by dialog, with the recommended option first, and chose it.

- Question: how is a repeated name written?
- Answer: "Ends with its name (Recommended)". `class State` in `Item.state.ts` is `$I.id("ItemState")`. The law
  holds that a name ends with its declaration's name (the first letter made a capital) and that no two declarations
  of a package share a name. A declaration whose own name is free in the package is still written as that name: the
  prefix is there only where uniqueness asks for one, and the writer chooses it.
- Rationale: no class is renamed and no import site changes, so `ItemState.State` reads as it does today; the
  identifier says which state it is; and the rule is one file's syntax plus the package's set of names, which the
  law already keeps. Rejected: a dotted name (`ItemState.State`: mirrors the import, but puts a dot in OpenAPI
  component names and metric labels, and the law would have to learn which namespace each file is read as);
  renaming the declarations (`ItemState.ItemState` at every import site of the 62, and natural names such as
  `GroupDecided` are already events); uniqueness in a file only (two schemas of one package with one identifier,
  which Effect numbers `State`, `State_1` in generated documents, against "an identifier is the package and a
  name").
- Reverse: rename the declarations and hold the name equal to the declaration again; the law's rule is one
  comparison.
