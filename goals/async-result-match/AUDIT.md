---
type: Research
title: AsyncResult guard audit
description: Every AsyncResult state guard in owned non-test source at the base, each migrated to a matcher or kept with its reason.
---

# AsyncResult guard audit

The base is `origin/main` at `182f7353f`. The census is
`rg -n "AsyncResult\.(isFailure|isSuccess|isInitial)\(|\.waiting\b"` over owned `.ts` and `.tsx` files, excluding
`test/`, `scratchpad/`, `.repos/` and `node_modules`: 70 guard calls in 30 files. The scope is the
[approved decision](../../explorations/traits/decisions/2026-12-09-match-async-results-approved.md): a chain over two
or more states of one result is migrated, and a lone single-state check keeps its guard.

Steps 2 to 4 of the [plan](PLAN.md) filled the tables below.

## Result

Guard calls (`AsyncResult.isInitial` / `isFailure` / `isSuccess`) in owned non-test source went from 70 in 30 files to
38 in 25 files. The 17 migrated chains now use an `AsyncResult` matcher in 11 files: 16 `AsyncResult.match` and one
`AsyncResult.matchWithWaiting`. Every kept site below is a single-state boolean, a lone conditional, an Option
extractor (the "Chains + Option extraction" scope was not chosen), a test that mixes two different results or an
unrelated fact, or code that builds a result instead of testing one. Reproduce the count with:

```sh
rg -c 'AsyncResult\.(isFailure|isSuccess|isInitial)\(' -g '*.ts' -g '*.tsx' -g '!**/test/**' -g '!scratchpad/**' -g '!.repos/**' -g '!node_modules' .
```

Each migrated site was read for all six cases (Initial, Failure and Success, each with and without `waiting`), and
produces what the guard chain produced in each. No site needed `matchWithError`. Only `confirmOnScreenOf` uses
`matchWithWaiting`, because its old first line returned on any waiting result.

## Migrated chains

Lines are at the base. Paths are relative to the repository root.

| File:line | Symbol | Matcher | Waiting behaviour kept |
| --- | --- | --- | --- |
| `packages/access/web/src/Consent/Consent.screen.tsx:22-24` | `clientLine` | `match` | Failure wins while waiting; a waiting Success shows the skeleton |
| `packages/access/web/src/Device/Device.screen.tsx:25-27` | `reviewLine` | `match` | as `clientLine`; the inner `O.isNone` became `O.match` in `readLine` |
| `packages/access/web/src/Device/Device.screen.tsx:44-46` | `decisionLine` | `match` | Failure wins while waiting; a waiting Success renders nothing |
| `packages/access/web/src/People/Groups.component.tsx:160` | `TeamList` | `match` | Failure wins; Initial renders nothing, as `AsyncResult.value` gave None |
| `packages/access/web/src/Session/UsernameDialog.component.tsx:72-81` | `UsernameSetting` | `match` | Failure wins; a waiting Success shows the form |
| `packages/access/web/src/Session/Passkey.component.tsx:49-58` | `RegisteredPasskeys` | `match` | Failure wins; a waiting Success shows the list |
| `packages/access/web/src/Session/BrowserAccounts.component.tsx:54-60` | `AccountChoices` | `match` | Failure wins; a waiting Success shows the accounts |
| `packages/access/web/src/Session/BrowserHandoff.component.tsx:45-58` | `BrowserHandoffDialog` | `match` | Initial and Failure show the Create button with their own `waiting`; the failure alert stays a sibling |
| `packages/access/web/src/Session/RecoveryHistory.component.tsx:43-64` | `ConfirmRecovery` | `match` | Initial and Failure render the same form, `failed` false or true, with their own `waiting` |
| `packages/access/web/src/Session/RecoveryHistory.component.tsx:92-117` | `OperatorRecovery` | `match` | as `ConfirmRecovery` |
| `packages/access/web/src/Session/RecoveryHistory.component.tsx:128-137` | `AccountHistory` | `match` | Failure wins; a waiting Success shows the activity |
| `packages/access/web/src/Session/Authenticator.component.tsx:82-98` | `SetupKey` | `match` | as `ConfirmRecovery` |
| `packages/access/web/src/Session/Authenticator.component.tsx:107-114` | `PasswordEnrollment` | `match` | as `ConfirmRecovery` |
| `packages/access/web/src/Session/Authenticator.component.tsx:127-141` | `EmailEnrollment` | `match` | as `ConfirmRecovery`; `sent` keeps its own guards |
| `packages/access/web/src/Session/Authenticator.component.tsx:152-153` | `EnrollmentSettings` | `match` | Failure wins; a waiting Success runs the same enabled, password and email chain |
| `packages/catalog/web/src/Result/ResultStep.rules.ts:62-63` | `takeBackAvailability` | `match` | Initial is Checking; a waiting Failure is Checking; Success ignores `waiting` |
| `packages/catalog/web/src/Review/ReviewConfirm.atoms.ts:137-139` | `confirmOnScreenOf` subscriber | `matchWithWaiting` | any waiting result and a settled Initial do nothing; a defect does nothing, as `findErrorOption` gave None |

The six form sites (`ConfirmRecovery`, `OperatorRecovery`, `SetupKey`, `PasswordEnrollment`, `EmailEnrollment`,
`BrowserHandoffDialog`) render the same root element from `onInitial` and `onFailure`, so React keeps the form's
input and focus when an attempt fails. The first five share `matchAttempt`
(`packages/access/web/src/Session/Attempt.rules.ts`), an `AsyncResult.match` that hands Initial and Failure to one
`onAttempt` with `failed` and `waiting`; Fallow's audit named the repeated three-handler match as a duplicate.

## Kept sites

| File:line | Symbol | Reason |
| --- | --- | --- |
| `packages/access/web/src/Consent/Consent.screen.tsx:48` | `saving` | single-state boolean |
| `packages/access/web/src/Consent/Consent.screen.tsx:60` | decision alert | lone conditional |
| `packages/access/web/src/Device/Device.atoms.ts:139-140` | `devicePending` | single-state boolean |
| `packages/access/web/src/Device/Device.atoms.ts:188` | `deviceSaving` | single-state boolean |
| `packages/access/web/src/SignIn/SignIn.rules.ts:25` | `failed` | Option extractor |
| `packages/access/web/src/SignIn/EmailCode.rules.ts:34` | `codeAlert` | Option extractor |
| `packages/access/web/src/SignIn/EmailCodeSignIn.screen.tsx:68` | alert | lone conditional |
| `packages/access/web/src/SignIn/SocialSignIn.component.tsx:35` | `refused` | one guard joined with an unrelated value (`returned`) |
| `packages/access/web/src/Session/UsernameDialog.component.tsx:26` | `failure` | lone conditional extractor |
| `packages/access/web/src/Session/UsernameDialog.component.tsx:61` | "Username saved." | lone conditional |
| `packages/access/web/src/Session/Session.atoms.ts:257` | `error` | Option extractor |
| `packages/access/web/src/Session/ContinueAsAccount.component.tsx:27` | early return | lone conditional: only Success draws |
| `packages/access/web/src/Session/ContinueAsAccount.component.tsx:44` | alert | lone conditional |
| `packages/access/web/src/Session/BrowserAccounts.component.tsx:71` | `AvailableAccounts` | two different results (`adding` and `changing`) |
| `packages/access/web/src/Session/BrowserAccounts.component.tsx:91` | alert | two different results |
| `packages/access/web/src/Session/BrowserHandoff.component.tsx:62` | failure alert | lone conditional, a sibling of the matched button |
| `packages/access/web/src/Session/BrowserHandoff.component.tsx:114` | alert | lone conditional |
| `packages/access/web/src/Session/Passkey.component.tsx:38` | alert | lone conditional |
| `packages/access/web/src/Session/Passkey.component.tsx:81` | remove alert | lone conditional on another result |
| `packages/access/web/src/Session/Passkey.component.tsx:101` | add alert | lone conditional |
| `packages/access/web/src/Session/Authenticator.component.tsx:135-136` | `sent` alert and code field | lone conditionals on another result |
| `packages/access/web/src/Session/Authenticator.component.tsx:212` | `AuthenticatorSignIn` `failed` | plain boolean prop; one component renders in every state |
| `packages/access/web/src/People/PeoplePage.screen.tsx:51` | `error` | Option extractor |
| `packages/catalog/web/src/Result/ResultStep.atoms.ts:51` | `takeBackReadOf` | lone conditional: settled Success against the rest |
| `packages/catalog/web/src/Review/LiveReview.atoms.ts:846` | changes follower | lone `isSuccess` side effect |
| `packages/catalog/web/src/Review/LiveReview.atoms.ts:850-851` | review follower | settled Success joined with an unrelated fact (`keptQueue`); gates a side effect |
| `packages/catalog/web/src/Import/ImportView.atoms.ts:57` | `followRemovalOf` | lone guard: only a settled Failure acts |
| `packages/catalog/web/src/Import/ImportPage.atoms.ts:59-60` | ask again | two different results, each a lone side effect |
| `packages/catalog/web/src/Catalog/LazyScreen.component.tsx:52` | `LazyScreen` | lone conditional |
| `packages/catalog/web/src/Catalog/Drawn.rules.ts:33` | `resultOf` `error` | lone conditional |
| `packages/catalog/web/src/Catalog/Drawn.rules.ts:70` | `openedOf` `failed` | lone conditional |
| `packages/client/src/Connection.atoms.ts:43` | `standsFailed` | boolean predicate |
| `packages/client/src/Member.rules.ts:40` | `askedOfAnswer` | boolean predicate |
| `apps/inventory/src/web/Shell/Workspace.component.tsx:77` | `Crumbs` `fileName` | lone conditional |
| `apps/inventory/src/web/Shell/SignedIn.component.tsx:84` | `development` | lone conditional: settled Success against the rest |
| `apps/inventory/src/web/Activity/ActivityPage.screen.tsx:76` | `shapeOf` `error` | lone conditional |

Plain `.waiting` reads (`disabled={r.waiting}`, `const reopening = useAtomValue(x).waiting`, selectors such as
`(result) => result.waiting`) are single-state booleans and are kept. `Optimistic.atoms.ts:62`, `Model.runtime.ts:814`
and `Api.runtime.ts:868` build a result and test none. The `waiting` fields in `apps/inventory/src/web/Gallery/` are
counts, not `AsyncResult`s.

## Trait check

`check_traits` with `match-async-results` ran on copies of the 11 changed files, with a copy of the unmigrated Consent
screen as a control. It flagged the control (violation 0.99) and nothing in ten of the files. In the eleventh it gave
a near-even finding (violation 0.38, compliant 0.37) on `AuthenticatorSignIn`. That finding was rejected: one
`ConfirmSecret` renders in every state, with `failed` and `waiting` passed as plain boolean props.
