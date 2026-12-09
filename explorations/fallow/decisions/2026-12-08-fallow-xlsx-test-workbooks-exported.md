---
type: Decision
title: "@beep/xlsx exports its test workbooks for the reader tests that share them"
date: 2026-12-08
state: answered
chose: benjamin
asked: dialog
options:
  - "Keep the export"
  - "Copy them back"
  - "A testing package"
recommended: "Keep the export"
answer: "Keep the export"
decides: "goals/fallow-burndown#5"
---

# @beep/xlsx exports its test workbooks for the reader tests that share them

Question: to share the xlsx fixture workbooks instead of copying them, `@beep/xlsx` exports its test support
(`@beep/xlsx/XlsxWorkbooks`, `test/support/workbooks.ts`), which catalog-web's reader tests import.

Answer: keep the export. Benjamin chose this; the agent recommended the same. It is the pattern of
`2026-12-08-fallow-openapi-test-helpers-from-schema`, and catalog-web already depends on `@beep/xlsx`.

Rejected: copying the workbooks back into each package with an intentional-duplication verdict each; and a new shared
test-support package.

Reverse: remove the export and copy the fixtures back by a new decision.
