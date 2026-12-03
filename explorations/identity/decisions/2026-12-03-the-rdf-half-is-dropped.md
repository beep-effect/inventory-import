---
type: Decision
title: "the RDF half of the identity package is dropped"
date: 2026-12-03
state: answered
---

Raised by research [01](../research/01-composer-usage.md) and [06](../research/06-beep-effect-upstream.md). He was
asked by dialog, with the recommended option first, and chose it.

`Term`, `Iri`, `PnLocal`, `IdentityRegistry`, `Fibered`, the generated registry data and `packages.ts` are 8,206 of
the package's 11,942 source lines and have no importer in this repository. No caller reads `iri`, `curie`,
`schemaId`, `slug` or `vocabRegistry`, or calls `rebase`, `class` or `key`. The ontology package has its own base
(`https://example.org/inventory-import`) and links schemas to terms through the kernel's `about*` pointers.

- Question: what happens to the RDF half?
- Answer: "Drop it all (Recommended)". The new package only names things: no authority, no prefix, no IRI or
  CURIE projection, no registry. `Curie` and `VocabShape`, the two types still imported, move to `@beep/vocabulary`,
  and `defect` moves to where its seven callers are.
- Rationale: code identity (which moves with the code) and term identity (versioned, deprecate-only) are two things,
  as the upstream audit concluded; this package is the first. Rejected: "Keep an optional authority" (two more type
  parameters on every composer for a value nobody reads) and "Keep the half as it is" (owned code under every law:
  about 264 findings with no ledger to hold them, research [05](../research/05-enforcement-machinery.md)).
- Reverse: a term package of its own, when the repository publishes IRIs.
