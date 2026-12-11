---
type: Decision
title: "access-web opens its value and browser files"
date: 2026-12-02
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Laws/Kinds.schema.ts
---

Step 11 of [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md) splits `Session.atoms.ts` of `packages/access/web`
by kind. After the split the app reads one value from the package (`SessionView`, at 3 places in
`SignedIn.component.tsx`, for example `SessionView.guards["signed-out"](view)`) and six browser functions
(`wasSignedIn`, `signedOutHere`, `sessionEnded`, `signInAs`, `signOut`, `signInWithPassword`; 2 app files and 3 app
tests). The decision of 2026-11-30 on which kinds a slice's web package opens keeps the value and browser kinds
closed for it. Asked by dialog, the recommended option first; the recommended option was chosen. The answer came in
the night of 2026-12-01 to 2026-12-02, while the orchestrator session reported that Benjamin had delegated decisions
to it, and the dialog did not say who answered: it is listed for him to confirm.

- Question: which kinds does access-web open to the app for what the Session split moves out of the atoms file?
- Answer: "Open value and browser (Recommended)".
- Rationale: a UI package opens the kinds others read of it, and here the app reads both; each file keeps the kind of
  what it holds, and the app changes only its import paths. The web layer joins the `exportedBy` of the value and
  browser rows of the registry, and access-web gains the keys `./*.value` and `./*.browser`. Catalog-web opens either
  kind only if something reads it. Rejected: "Open value only" (the six functions would sit in a runtime file, which
  is for code that works through the registry, not storage and sign-in code); "Open neither" (the app would read the
  view through new rules helpers, so app code would change shape at 3 places in a step meant to move files).
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md), step 11.
- Reverse: take the web layer out of the two rows and the two keys out of access-web's `package.json`, move the six
  functions to `Session/Session.runtime.ts`, and read the view through rules helpers. Nothing stored or shown changes.
- Confirmed: Benjamin confirmed this by dialog with the orchestrator on 2026-12-02.
