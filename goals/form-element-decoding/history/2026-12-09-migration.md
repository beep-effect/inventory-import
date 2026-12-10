---
type: History
title: Native submission census and migration
description: The tracked-source search, seven application reads, retained uses, and parity tests for native submissions.
---

# Native submission census and migration

Base revision `224a2acc83`. Run these commands at the repository root, substituting the revision under review for HEAD when comparing snapshots.

```sh
git grep -nE '\bFormData\b|\.namedItem\(|\.elements\b' HEAD -- '*.[jt]s' '*.[jt]sx' '*.m[jt]s' '*.c[jt]s'
git grep -nE 'onSubmit=|\.requestSubmit\(|HTMLFormElement|\.formData\(' HEAD -- '*.[jt]s' '*.[jt]sx'
git grep -nE 'currentTarget\.value|target\.value|querySelector.*(input|select|textarea)' HEAD -- '*.[jt]s' '*.[jt]sx'
```

The first search includes constructor declarations and aliases, qualified names, destructured FormData and references to a snapshot. Read the submit callbacks and their callees for indirect field access. The second and third searches cover DOM reads that never mention FormData. There were 16 JSX submit bindings on the base.

| Source under packages/access/web/src | Previous read | Submission after migration and parity evidence |
| --- | --- | --- |
| Session/BrowserHandoff.component.tsx | First handoff text, reset, wrap as a secret | The input names the token field of the existing HandoffCode schema. The handoff test submits two controls with the same name, redeems the first and clears the form. |
| Session/Authenticator.component.tsx | First confirmation, string guard, reset | One redacted confirmation for the existing action, including the recovery and trust flags. The authenticator test observes the submitted atom and cleared control. |
| Session/Passkey.component.tsx | Chained get of name | The passkey test sends the plain name and checks the input after submit. |
| Session/UsernameDialog.component.tsx | Chained get of username | The username test sends the redacted entry with the prior username from session state. |
| Session/ChangeEmail.component.tsx | Two gets from a local alias | The address-change test checks invalid email, a disabled field and a valid pair. Browser validation and the feedback belong to this step under the [two-field decision](../../../explorations/ideal-architecture/decisions/2026-12-09-change-email-keeps-native-validation.md). |
| SignIn/EmailCodeFlow.rules.ts | Conditional key, email or code | The active step receives its own reader. A mounted reset request sends only the address. Verification decodes and clears its code. Email sign-in and new-address confirmation use the same code handler. |
| SignIn/ResetPassword.screen.tsx | Second snapshot in the code callback | The reset test sends code and password together. A missing or file-valued password clears a successfully read code and never submits an invalid pair. |

Run `bun run --cwd packages/access/web test -- test/Session/NativeSubmission.test.ts` for the mounted paths. The tests drive browser forms in jsdom and observe the atom boundary. They use synthetic field values.

The upload fixture at packages/catalog/web/test/Upload/FileOverPage.test.ts uses an empty multipart container. The patch test checks an HTTP body's type. Other elements references are compiler, schema, XML and application model properties. The managed item, dimensions, vendors, sign-in and people editors already submit typed form state. Operator recovery, organization creation, assistant prompts and inline cell edits use controlled state. Their change events, focus queries and refs serve live interactions and do not reconstruct a submission. These retained cases require no new reader.

## Deterministic check

The schema-operations law resolves immutable local aliases and follows a field read back to its native constructor. On the seven original handlers it diagnosed eight source lines, including both reads on Change Email. Scanning the same seven files after migration produced zero diagnostics. The CLI tests cover direct and qualified construction, aliased constructors and snapshots, dynamic keys, imported and locally shadowed constructors, empty multipart containers, outbound requests and managed forms. The shared adapter owns the remaining scalar lookup. The law makes no claim about mutable aliases or arbitrary interprocedural data flow.

## Verification

The access package passed 240 tests, including [seven mounted submit tests](../../../packages/access/web/test/Session/NativeSubmission.test.ts). The shared form package passed 95 tests, including [preparing the decoder in a Node environment without HTMLFormElement](../../../packages/foundation/ui-system/form/test/ScalarForm.test.ts). The [schema-operations fixtures](../../../packages/tooling/tool/cli/test/SchemaOperations.test.ts) passed all 11 tests. The three packages passed their TypeScript checks. The existing one-union-per-question trait flagged EmailCodeFlow's props. Its done, waiting and awaitingCode flags concern distinct UI questions and this migration changes only its submission callbacks.

## Advisory assessment

The classifier was exercised in fresh stores with four base files (handoff, Change Email, the email-code dispatcher and Reset Password), their migrated counterparts and the managed item form. The original five-field wording missed the TR-5 detection threshold on the base files. A trial revision that explicitly identifies the owning reader and raw secret wrapping flagged all four prior handlers and none of the five controls in two independent runs. The deterministic law is the enforcement for the eight observed scalar reads.

The overnight orchestrator approved the exact tested replacement under delegated authority. Both fresh runs flagged BrowserHandoff, ChangeEmail, EmailCodeFlow and ResetPassword on the base revision. Neither reported a violation in the four migrated files or in ItemEdit.form.ts. Every reported file and chunk agreed across runs, with four true positives, zero false positives and no inconclusive reports in either run. The registered trait and the [decision](../decisions/2026-12-10-submit-managed-forms-through-their-field-codecs.md) retain the approved scope.

The changed-file checks passed 223 tasks before the local compute hold. The [hosted migration checks](https://github.com/beep-effect/inventory-import/actions/runs/48454343971) validated the published head `665dd34d9d`.

## Hosted review

The first hosted Fallow audit on [the migration](https://github.com/beep-effect/inventory-import/pull/1551) flagged the complexity of resolving constructors and immutable snapshots. Both now use the same backward walk through local constant declarations. The 11 schema-operations tests and the CLI's TypeScript check passed after the change. The local Fallow audit against the implementation base reported no introduced issues in the 30 changed files.

The [hosted Fallow audit](https://github.com/beep-effect/inventory-import/actions/runs/48454343747/job/148838449511) passed on `665dd34d9d`. Its [remaining warning](https://github.com/beep-effect/inventory-import/pull/1551#issuecomment-7571972266) concerned the existing override for `@alchemy.run/ontology`, already present on the branch base. The dependency changes in this migration add the existing jsdom version to the catalog for the mounted submit tests.

## Final census on main

The [merge queue run](https://github.com/beep-effect/inventory-import/actions/runs/48457770369) landed [the migration](https://github.com/beep-effect/inventory-import/pull/1551) at `52b4d9c9d714d248398badf0e90cf9f1c2d230f8`. Repeating all three searches against that revision of main found the same 16 JSX submit bindings as the base. Only the shared scalar reader constructed FormData from a form in production. The drag-and-drop test constructed an empty FormData, and the source-check tests contained deliberate examples of direct, aliased and shadowed reads. Comparing the migration head with the candidate also surfaced field-change handlers, DOM focus and selection, and schema syntax tree elements. None read a submitted form.
