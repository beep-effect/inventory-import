---
type: Decision
title: "the client's toasts live in Toast.browser.ts"
date: 2026-12-01
state: answered
---

Step 9 of [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md) splits `packages/client/src/SayError.rules.ts` in
three: the sentences stay rules, the install state is a runtime file, and the three functions that draw a toast with
sonner (`toastError`, `toastCause`, `reloadAction`) are a browser file. Research 06 left that file's name open. It
touches 1 file and the 10 files outside the client that read it, for example `Optimistic.atoms.ts` reading
`toastCause`. Asked by dialog, the recommended option first; the recommended option was chosen. The answer came on the
night of 2026-12-01, while the orchestrator session reported that Benjamin had delegated decisions to it: it is listed
for him to confirm.

- Question: which file holds the client's three toast functions?
- Answer: "Toast.browser.ts (Recommended)": `packages/client/src/Toast.browser.ts`, read as
  `@inventory/client/Toast.browser`. Every function keeps its name.
- Rationale: the name says what the file does, which is draw a toast, and research 06 recommended it. Rejected:
  "SayError.browser.ts" (one stem for the sentences, the install state and the toasts, but the file says nothing of
  an error's words: it draws).
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md), step 9.
- Reverse: rename the file to `SayError.browser.ts` and change its readers' import lines.
- Confirmed: Benjamin confirmed this by dialog with the orchestrator on 2026-12-02.
