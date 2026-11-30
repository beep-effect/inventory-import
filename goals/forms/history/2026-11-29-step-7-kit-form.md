---
type: History
title: "Step 7: the kit's old form is gone"
description: Removal of the kit's old form, the standard for forms, and the acceptance evidence left for the last pull request.
from: goals/forms
---

# Step 7, 2026-11-29

The kit's `components/form.tsx` had no caller. Step 7 removed the component, its export, the dependency from
both manifests and the root catalog, and its syncpack, lint, ledger and lockfile entries. The app and kit
already had no `@hookform/resolvers` dependency. The [kit guide](../../../docs/kit.md) now points to
`@inventory/form`, and [the standard](../../../docs/standards/forms.md) records the rules used by the five forms.

## Acceptance checked in this worktree

- `git grep -n 'packages/ui\b'` finds dated records, other goals' records, fixtures and the acceptance check itself.
  The LazyScreen comment and CreatePackage's real stylesheet example and path test use the current kit. The
  CreatePackage miniature repository provides its own existing locations. The command adds the new package to
  those lists and preserves their existing entries. The kit manifest still says `ui-system`.
- The form package and tests are at `packages/foundation/ui-system/form`. The scratch log records the graduation
  and the experiment folder has no tracked files. The atoms lint names the integration hook exception.
- A source grep finds the six `.useForm(` calls for the five form surfaces (sign-in has two modes). The old
  `addEmail`, `addRole`, `emailTyped`, `passwordTyped`, `nameTyped`, `organizationTyped`, `submitAttempt`,
  `lastAttempt`, `DimensionsScope`, `VendorsScope` and `makeFormScope` names are gone from app and package code.
- The [Add person](2026-11-29-step-3-add-person.md), [sign-in](2026-11-29-step-4-sign-in.md),
  [sign-up](2026-11-29-step-4a-sign-up-boxes.md), [popover](2026-11-29-step-5-cell-popovers.md) and
  [item editor](2026-11-29-step-6-item-editor.md) notes hold the earlier browser evidence. The editor and Add
  person showed a server refusal on a box, as did sign-up for a duplicate email. Sign-in's credential refusal
  was shown on the whole form. Both popovers showed local validation and correction. Their submits save locally
  and have no server refusal to show. Benjamin chose to reword the acceptance box to what shipped
  ([decision](../../../decisions/2026-11-30-how-the-forms-spec-box-on-what-was-seen-closes.md)); it is ticked. No
  browser was run in step 7: it changes nothing a person sees.
- The item editor's tests cover the rejected draft and its box marks and the retry after someone else's save.
  The [item editor](2026-11-29-step-6-item-editor.md) and [second save](2026-11-29-step-6a-edit-again-keeps.md)
  notes record the earlier browser checks.
- `git grep` for the old item reader and opener finds the parity record in tests and the CLI's unrelated
  `formOf` for try statements. `readDimensions` and `readVendors` still serve the import and the codecs call
  them for their shared rules. The old popovers' save-time form readers are gone. Steps 5 and 6 record the
  parity checks. The kit form, its export and its dependency are gone.
- The last pull request's full gate belongs to CI: this pull request merges itself only once CI's checks pass, so
  the box is ticked and the SPEC marked done in the same pull request.

## Local checks

Import sorting, module headers, config sync, the docs law and the import law passed. The kit, form package
and app passed their type-check, lint and test tasks, with 62, 45 and 154 tests respectively. The focused
catalog form tests passed all 34 cases and the CreatePackage tests passed all 19.

The single `bun run check:changed` passed 150 of 153 tasks. Encoded generation read the stale linked-worktree
index and failed on the deleted file. The lockfile law and two lockfile tests hit Bun's read-only temporary
directory. One test each in `PrHook.test.ts` and `PushHook.test.ts` timed out at 30 seconds. Encoded generation
passed with a staged alternate index. The lockfile law and all four lockfile tests passed with writable Bun
temporary directories. The two hook test files passed all 104 tests when run separately.

After the merge of main (2026-11-30, by the orchestrating session): `bun run check:changed` passed 152 of 153
tasks. The one that failed is `@beep/repo-cli#test`, in `DeployWorkflow.test.ts`: two tests that hold the deploy
workflow's variables, failing on `TELEMETRY_TRACE_SAMPLING_RATE`, which main's telemetry change (fdd27b4e) added to
the workflow. This branch touches neither file. Main mended it in pull request 348 (6da9bad5); the check's result after that
merge is in this step's pull request.
