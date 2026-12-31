---
type: Decision
title: "An import takes 3,000 rows at most"
date: 2026-12-31
state: answered
chose: orchestrator
asked: delegated
options:
  - "3,000 rows"
  - "Rebuild for 50,000"
  - "Keep 50,000 as it is"
recommended: "3,000 rows"
answer: "3,000 rows"
decides: goals/offline-import-readiness#7
governs:
  - packages/catalog/contract/src/Staging/Staged.read.ts#maxStagedRows
  - packages/catalog/domain/src/Staging/Staging.rules.ts#stagingProblem
---

# An import takes 3,000 rows at most

**Question.** How large a file should the import accept, online and offline?

**Answer.** 3,000 rows. Benjamin was asked and had not answered within the hour. The standing rule then let the
orchestrator take the recommended option. This is not Benjamin's answer, and he can change it at any time.

**What the person sees.** A larger file is refused before anything is sent. The message gives the file's row count, the
limit and the advice to split it. Offline import has the same limit and no separate limit on columns.

A data row is any row under the heading that holds something. A total row counts, and the heading and blank rows do not.

**Rationale.** The server stops at 128 MB of memory. These are single runs with a file of 6 columns, 50,000 items in
stock and the server held to that memory:

| Rows in the file | What happened |
| --- | --- |
| 3,000, all already in stock | Passed, with 103 MB at the end of the upload and 76 MB later |
| 4,000 | Passed, with 125 MB and nothing to spare |
| 5,000 | The server ran out of memory at the end of the upload |
| 50,000, without the memory cap | Took 237 seconds to reach Review |

A file with many columns needs more memory. That is a separate question, which this answer does not settle.

**What happens to the data.** No stored import is refused. Imports and offline drafts of up to 50,000 rows made under
the earlier limit still open, and can be confirmed or removed. An upload that had begun but not finished under the
earlier limit is refused when it finishes. An older draft over the limit whose file was not yet sent stays on its device
and is not shared.

**How to reverse.** Change one constant, `maxStagedRows`, and measure the server's memory first.
