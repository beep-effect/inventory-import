---
type: Decision
title: "ISO days project as dates (decision 51)"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Typed date — Add format \"date\" to IsoDate metadata and project xsd:date for native date comparisons while preserving the wire string (reviewing the schema metadata diff)."
  - "Patterned string — Keep xsd:string with the date regex pattern, requiring conversion for date comparisons."
recommended: "Typed date — Add format \"date\" to IsoDate metadata and project xsd:date for native date comparisons while preserving the wire string (reviewing the schema metadata diff)."
answer: "Typed date — Add format \"date\" to IsoDate metadata and project xsd:date for native date comparisons while preserving the wire string (reviewing the schema metadata diff)."
decides: goals/catalog-and-shacl
---

# ISO days project as dates (decision 51)

## Question

(Decision 51) The stored crate's discontinuation day encodes as "2025-02-26". How should the ontology represent that day?

## Answer

Benjamin chose the recommended option. Add format "date" to [IsoDate](../../../packages/catalog/contract/src/Item/values/IsoDate.value.ts) metadata and project xsd:date. Preserve the encoded day string and review the schema metadata diff during implementation.

## Rationale

The [stored crate assertion](../../../apps/inventory/test/server/Imports.slow.test.ts) gives the discontinuation day 2025-02-26. A date datatype permits direct calendar comparisons without adding an instant or timezone. A patterned string would require conversion in each date query.

## How to reverse

Restore the patterned string mapping and update the shape and date comparisons while retaining the same encoded day.
