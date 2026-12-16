---
type: Decision
title: "a tagged error of a UI package sits beside the code that fails with it"
date: 2026-11-30
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Laws/internal/uiHoldsCode.ts
---

Left open by the dry run and met by step 6 of [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md), whose law of
what a UI file holds must know where a tagged error may sit. Counted on 2026-11-30: 14 `S.TaggedError` classes in 11
files, in `.atoms.ts` (`Session`, `Upload`, `Member`, `ReviewRegion`), `.browser.ts` (`Chunk`, `File`, `Locks`),
`.form.ts` (`SignIn`, two), `.hook.ts` (`SavedProgress`), `.runtime.ts` (`Catalog`) and the form package's
`Form.ts`. No UI layer holds the `errors` kind. Asked by dialog, the recommended option first. He chose the
recommended option.

- Question: where does a tagged error of a UI package live when what fails with it is no rules file?
- Answer: "Beside the code that fails (Recommended)": in the file of the function that fails with it, whatever
  that file's kind. None of the 14 move, the registry does not change, and the law lets a tagged error pass in any
  UI kind.
- Rationale: the domain's rule, "a tagged error beside the function that returns it", carried over. Rejected: "An
  errors kind for the UI layers" (about nine new `<Stem>.errors.ts` files, every importer changes); "Each error is a
  value" (14 new files, and the value kind then holds two sorts of thing).
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md), step 6, `block-files-holds`.
- Reverse: give the UI layers the `errors` kind and move the classes in the packages' steps.
