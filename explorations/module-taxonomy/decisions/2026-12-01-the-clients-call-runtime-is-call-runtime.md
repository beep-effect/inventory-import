---
type: Decision
title: "the client's call runtime is Call.runtime.ts"
date: 2026-12-01
state: answered
---

Step 9 of [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md) splits the client's `Api.atoms.ts`, and its
factories become `Api.runtime.ts`. The client already holds `ApiRuntime.runtime.ts` (`makeApi`, its `call`,
`callWrite` and `fork`, and the write retry), and the app has an `Api.runtime.ts` of its own, so three files would
read alike. Research 06 left the rename open. It touches 1 file and 7 import lines outside the client, for example
`packages/catalog/web/src/Catalog.runtime.ts`. Asked by dialog, the recommended option first; the recommended option
was chosen. The answer came on the night of 2026-12-01, while the orchestrator session reported that Benjamin had
delegated decisions to it: it is listed for him to confirm.

- Question: does `ApiRuntime.runtime.ts` keep its name beside the new `Api.runtime.ts`?
- Answer: "Rename to Call.runtime.ts (Recommended)": the file is `packages/client/src/Call.runtime.ts`, read as
  `@inventory/client/Call.runtime`. No exported name changes.
- Rationale: its stem no longer reads like `Api.runtime.ts`, and it says what the file holds: the calls. Research 06
  recommended it. Rejected: "Keep ApiRuntime.runtime.ts" (no rename, but `Api.runtime.ts` and `ApiRuntime.runtime.ts`
  sit side by side in the client, with a third `Api.runtime.ts` in the app).
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md), step 9.
- Reverse: rename the file back and change its 7 readers' import lines.
- Confirmed: Benjamin confirmed this by dialog with the orchestrator on 2026-12-02.
