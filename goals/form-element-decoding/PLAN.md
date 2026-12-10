---
type: Plan
title: Form element decoding migration plan
description: Inventory manual reads, migrate each action with parity evidence, then use the observed signals for enforcement and agent guidance.
---

# Form element decoding migration plan

The [goal](SPEC.md) defines acceptance.

| # | Step | Status |
| --- | --- | --- |
| 1 | Record the initial constructor census and the observable differences among handlers. | done |
| 2 | Expand the census to aliases, qualified constructors, form.elements, namedItem and equivalent submitted-field reads. Classify each site against FO-1 and record why. | done |
| 3 | Prove the native read boundary on handoff, then migrate accepted sites. Record the old and new source, signal, behavior test and outcome for each. | done [migration](history/2026-12-09-migration.md) |
| 4 | Derive and test the narrowest deterministic source law supported by the inventory. Wire it into the existing check and show a failing fixture and quiet controls. | done |
| 5 | Use the migration evidence to draft, approve, register and exercise the complementary trait and add agent-facing usage guidance. | done [qualification](history/2026-12-09-migration.md) |
| 6 | Repeat the census, reconcile retained uses, verify the normal submit paths and checks, and close through the goal gate. | done [final census](history/2026-12-09-migration.md#final-census-on-main) |

## Initial inventory

At `f21537e9e0`, `git grep -nF 'new FormData(' -- '*.ts' '*.tsx' '*.js' '*.jsx'` finds seven application reads and one test fixture. The following paths are relative to packages/access/web/src. This literal search seeds step 2.

| Site | Data and identifying signal | Behavior to preserve or verify |
| --- | --- | --- |
| Session/BrowserHandoff.component.tsx:89 | Chained get of handoff, string guard | Reset after successful read. Redeem a redacted token. The wire field is named token. |
| Session/Authenticator.component.tsx:49 | Chained get of confirmation, typeof guard | Reset before submitting the redacted confirmation. |
| Session/Passkey.component.tsx:93 | Direct currentTarget, get of name | Add a passkey with its plain display name. |
| Session/UsernameDialog.component.tsx:33 | Direct currentTarget, get of username | Redact the entered name and retain previous from component state. |
| Session/ChangeEmail.component.tsx:80 | Local data alias, two gets and a joint guard | Submit current-code and email together, both redacted. Assess managed-form eligibility under FO-1. |
| SignIn/EmailCodeFlow.rules.ts:35 | Dynamic key selected by awaitingCode | Only decode the active step. Follow all users of the shared callback, including verification and sign-in. |
| SignIn/ResetPassword.screen.tsx:69 | Receives the live form from the code callback and reads password | Snapshot code and password together. Preserve clearing after the password read even when its guard fails. |

The zero-argument constructor at packages/catalog/web/test/Upload/FileOverPage.test.ts:49 backs a drag-and-drop fixture. Keep it as a negative control. Inspect each candidate's data flow before turning a lexical match into a violation.

## Migration and verification

Seven source files shared eight manual scalar reads. The native actions now submit through the shared reader, which takes the first successful control for each schema key. The address-change step keeps browser validation for both fields under its [documented exception](../../explorations/ideal-architecture/decisions/2026-12-09-change-email-keeps-native-validation.md). Password reset reads its code and password from the same submission.

The [migration history](history/2026-12-09-migration.md) records each site's disposition, behavior tests and the source check's fixtures. The [registered trait](../../.agents/traits/decode-the-active-form-submission.md) covers both native actions and managed editors. In each of two qualification runs it flagged all four original breaches and none of the five controls. The [delegated decision](decisions/2026-12-10-submit-managed-forms-through-their-field-codecs.md) preserves the approved wording.
