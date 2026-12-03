---
type: Decision
title: "an llms.txt for each package under a root one, a Markdown twin for each module, and JSON-LD in schema.org terms only"
date: 2026-12-03
state: answered
---

Raised by research [08](../research/08-json-ld-and-llms-txt.md): `llms.txt` v2.1 lets the most specific file
apply; there are about 980 public modules in 32 packages. He was asked by dialog, with the recommended option
first, and chose it.

- Question: which layout and which JSON-LD shape?
- Answer: "Per-package llms.txt, schema.org only (Recommended)". A root `llms.txt` lists the packages; each
  package has its own, listing its modules; each module page has a `.md` twin. JSON-LD uses only schema.org terms:
  an `APIReference` page, `SoftwareSourceCode` for a module, an export, an overload and an example, `DefinedTerm`
  for a category and a standalone `BreadcrumbList`. A pure function makes it from the model, and a test loads
  every page as a graph and refuses a blank node.
- Rationale: an agent reads the file of the package it works in. Rejected: "One root llms.txt and llms-full.txt"
  (neither fits a context, and the second is not in the spec); "Our own code ontology" (minted code IRIs, which the
  identity exploration dropped).
- Follows: the pages carry no ontology IRI, so decision 7 of erp-ontology stands as it is.
- Reverse: add a root `llms-full.txt` from the same twins.
