---
type: History
title: Take-back readiness before the next step 7 rerun
description: The wait-and-explain change, its evidence, and the staging journey still to run.
---

[Benjamin chose to wait and explain](../decisions/2026-12-05-wait-and-explain-take-back.md) after the
[independent rating](https://github.com/beep-effect/inventory-import/pull/1215) put release confidence at 9.5.

The Result keeps its stored counts and take-back preview. It follows the member's live ImportStatus for the last
confirm, waits for the item-writing event and refreshes a Result whose press has fallen behind. A refusal still
refreshes the view and tells the reader why the server refused. The legacy D1 path and a retry after the model has
accepted a take-back can still finish through the existing handler.

The next rerun needs one main revision with green hosted CI and a completed staging deploy at that revision. Repeat
the fresh-clone quick start and the browser journey in the dedicated acceptance organization. Record the baseline,
the 200-row accounting, an independent read of the imported items and the first enabled Take back press. Keep the
response body if a conflict occurs. Compare the final inventory with the baseline and send the evidence for a new
independent rating.
