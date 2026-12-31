---
type: Decision
title: "Many columns that are not imported are counted, and listed on request"
date: 2026-12-31
state: answered
chose: orchestrator
asked: delegated
options:
  - "Count them, list on request"
  - "Name the first few"
  - "Small scrolling list"
recommended: "Count them, list on request"
answer: "Count them, list on request"
decides: goals/offline-import-readiness#7
governs:
  - packages/catalog/web/src/Import/ImportWords.data.ts#maxNamedColumns
  - packages/catalog/web/src/Import/NotImportedColumns.component.tsx#NotImportedColumns
---

# Many columns that are not imported are counted, and listed on request

**Question.** How should the import name columns it does not import when there are many?

**Answer.** Count them, and list them on request. Benjamin was asked and had not answered within the hour. The standing
rule then let the orchestrator take the recommended option. This is not Benjamin's answer, and he can change it at any
time.

**What the person sees.** Up to three columns are each named, with how many rows have a value, as before. A name longer
than 40 characters is cut, and the step shows it whole nowhere. From four on,
one line says how many there are, such as "185 columns are not imported". A press opens a list with each column's whole
name and how many rows have a value in it. The Import button stays in view whatever the number.

The orchestrator set the limit of three. The question said only "a few", so that number was not in it.

The count includes columns with a name and no value in any row, as the sentences did before.

**Rationale.** One sentence for each of 185 columns was 1,240 pixels high. It left the table no height and put the
Import button below the edge of a page that does not scroll.

**What happens to the data.** Nothing changes. The same columns are left out as before.

**How to reverse.** Change one constant, `maxNamedColumns`, for another limit. The other two options need another
drawing of `NotImportedColumns`, which every step shares.
