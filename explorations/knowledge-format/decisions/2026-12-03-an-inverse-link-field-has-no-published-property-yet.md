---
type: Decision
title: "An inverse link field has no published property until something needs one"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "Leave both unset"
  - "Name the inverses now"
  - "Only superseded_by"
recommended: "Leave both unset"
answer: "Leave both unset"
reversal: "Record `dcterms:isReplacedBy` on `superseded_by:`, and a PROV inverse on `goals:` if the field is still there."
---

Question: step 5 of [`documents-graph`](../../../goals/documents-graph/SPEC.md) gives each link field one definition: its name, what it asserts, the types it may point at, its inverse's name and the published property it maps to. Nothing is emitted; the property is a name held in the schema. The research names one for `from:` (`prov:wasDerivedFrom`) and one for `supersedes:` (`dcterms:replaces`), and none for the two fields that are inverses: `goals:` on 15 explorations (59 values, removed in step 7) and `superseded_by:`, which a command writes on decisions (11 values). What do those two hold?

Answer: nothing yet. Both are left unset, and the definition says plainly that no published property is recorded for them. A name is added when something reads it. He was asked by dialog, with this option first. "I chose; the agent recommended the same."

Rationale: the forward field already carries the researched name, and [a link is written once](2026-12-03-a-link-is-written-once-at-the-end-that-asserts-it.md), at the end that asserts it: the inverse is that same fact printed. [No RDF is generated until something needs it](2026-12-03-no-rdf-is-generated-until-something-needs-it.md), so nothing reads the name today, and `goals:` is about to be removed. Rejected: naming both now, which records names no research stands behind, one of them for a field that is going; naming `superseded_by:` alone as `dcterms:isReplacedBy`, which is the defined inverse and still has no reader.
