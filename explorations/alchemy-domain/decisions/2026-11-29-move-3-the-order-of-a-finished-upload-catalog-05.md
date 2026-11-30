---
type: Decision
title: "Move 3: the order of a finished upload (catalog-05)"
date: 2026-11-29
state: answered
---

| Asked | Options (recommended first) | Answer |
| --- | --- | --- |
| When a person finishes an upload, the server copies the file's pieces into a draft (D1) and records `ImportStaged` in the model. The brief doesn't say which comes first. Which order? | Record first: the finish sends `StageImport`, and `DraftRows`, on `ImportStaged`, makes the draft from the upload, moves its pieces and writes the "Uploaded a file" line in one batch, each once; D1 batch first: the finish copies the pieces and makes the draft, then sends `StageImport`, with a fourth draft status ("staging") until the record lands | "Record first" |

I chose; the agent recommended the same. The finish sends `StageImport`. On `ImportStaged`, `DraftRows` makes the
draft from the upload, moves its pieces and writes the "Uploaded a file" line in one batch, each once, as decision 5
has a confirm's batch. No draft says "open" before the model does, and a finish sent twice stages once. Rejected: the
D1 batch first, which needs a "staging" status so the open list does not offer an import whose acts are refused.
Reverse: a new decision by him.
