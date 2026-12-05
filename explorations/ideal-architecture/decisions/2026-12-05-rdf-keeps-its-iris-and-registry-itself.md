---
type: Decision
title: "@beep/rdf keeps the IRI and registry modules it needs itself"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Inside @beep/rdf"
  - "Reuse @beep/vocabulary"
  - "Back into @beep/identity"
recommended: "Inside @beep/rdf"
answer: "Inside @beep/rdf"
decides: goals/modeling-ports
superseded_by:
  - "explorations/ideal-architecture/decisions/2026-12-05-iri-gets-its-own-small-package#the IRI schema"
---

# `@beep/rdf` keeps the IRI and registry modules it needs itself

## Question

Upstream, `@beep/rdf` (and the files of `@beep/text` and `@beep/markdown` it reaches) take `IRI`, `IRIReference`,
`RegistryVocab`, `iri`, `namespace`, `mint`, `SafePnPrefix` and `NamespaceIri` from the old `@beep/identity`
(`Iri`, `Registry`, `PnLocal`, `Term`). This repository's redesigned identity package has none of them. Where do they
live after the port?

## Answer

"Inside @beep/rdf". The modules rdf reaches from the old identity package are ported into `@beep/rdf` as its own
(for example an IRI schema module and a registry module), exported only where another ported package needs them.
`@beep/identity` stays one file, and `@beep/vocabulary` is untouched.

- Rejected: "Reuse @beep/vocabulary", which couples rdf to the ERP vocabulary's package, and "Back into
  @beep/identity", which undoes part of the one-file redesign.
- Lands with: [goals/modeling-ports](../../../goals/modeling-ports/SPEC.md).
- Reverse: move the modules into `@beep/vocabulary` or `@beep/identity` and point rdf at them.
