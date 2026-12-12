---
type: History
title: "Admin operator guardrails and impersonated activity attribution hosted checks (step 12)"
description: "Hosted auth-integration.yml run 48926157161 proof for step 12 (trial-operators: non-operator 403 refusal, closed admin routes, ban/unban and session revocation, marked 1-hour impersonation guardrails, and Prairie import activity operator attribution) after PRs #1741, #1742, and #1744, plus verified teardown."
---

# Admin operator guardrails and impersonated activity attribution hosted checks (step 12)

On 2026-12-12, `auth-integration.yml` (`proof=plugin-checks`) passed all three jobs on `main` (`e1e33762f987df26e683d70ec658725b107de016`) in run [`48926157161`](https://github.com/beep-effect/inventory-import/actions/runs/48926157161), completing the hosted proof for Step 12 (`Admin`).

## Implementation landed before this run

- **Operator impersonation guardrails and People API refusals (PR [#1741](https://github.com/beep-effect/inventory-import/pull/1741), `935e6c4944d73814bd3b0a56c02bbb1911c8a584`):**
  - Blocked membership, team, and defined-role mutations on both Better Auth and `/api/v1/people/*` while an operator is signed in as another person (`OperatorMembership` 403 / `OPERATOR_CANNOT_CHANGE_MEMBERSHIP` 403), preserved group audit attribution, and extended `bun run --silent beep app auth trial-operators` (`apps/inventory/cli/src/commands/Auth/AuthTrialOperators.command.ts`).
- **Operator attribution through the catalog model and Activity projections (PR [#1742](https://github.com/beep-effect/inventory-import/pull/1742), `bd85460a50c74ebf4d0f7395e43581301b739d54`):**
  - Carried `operator` as an `emptyWhenLeftOut` bounded string through `CatalogActor.Actor`, the six Activity-emitting Import events, `DraftRows`, and `ImportBatches`, adding `importLineRow.operator` via migration `20261212002126_import_operator_attribution`.
  - Recorded delegated orchestrator decisions [`2026-12-12-catalog-activity-names-the-operator.md`](../decisions/2026-12-12-catalog-activity-names-the-operator.md) and [`2026-12-12-operator-is-a-plain-string-on-the-actor.md`](../decisions/2026-12-12-operator-is-a-plain-string-on-the-actor.md), and filed follow-up issue [#1743](https://github.com/beep-effect/inventory-import/issues/1743) for `ModelLineStoreD1.recent` dropping `ImportedItems` lines once an import batch is removed.
- **Session `impersonatorName` on the model Worker (PR [#1744](https://github.com/beep-effect/inventory-import/pull/1744), `e1e33762f987df26e683d70ec658725b107de016`):**
  - Declared `session.additionalFields.impersonatorName` once on `authRules` (`packages/access/host/src/AuthOptions.config.ts`) and removed the duplicate plugin schema field from `accountOperators` (`packages/access/host/src/Operators.config.ts`) so both the site Worker and `ModelSignIn` (`apps/model/src/SignIn.layer.ts`) read `impersonatorName` on marked sessions.
  - Added shared D1 regression coverage in `apps/model/test/SignInDrizzle.slow.test.ts` proving `ModelSignIn` reads `impersonatorName` on a site-issued impersonation cookie.

## Hosted run `48926157161`

- Workflow: `auth-integration.yml` (`proof=plugin-checks`) at revision `e1e33762f987df26e683d70ec658725b107de016`
- Job 1 ([`150477044335`](https://github.com/beep-effect/inventory-import/actions/runs/48926157161/job/150477044335)): `Verify trial provider accounts` — `success` (`03:37:37Z`–`03:38:12Z`)
- Job 2 ([`150477243250`](https://github.com/beep-effect/inventory-import/actions/runs/48926157161/job/150477243250)): `Apply the integration stage and run its plugin checks` — `success` (`03:38:16Z`–`03:59:06Z`)
- Job 3 ([`150483597414`](https://github.com/beep-effect/inventory-import/actions/runs/48926157161/job/150483597414)): `Remove the dedicated stage and verify its resource IDs` — `success` (`03:59:09Z`–`04:01:27Z`)

### Observed checks (step 12)

- **`bun run --silent beep app auth trial-operators`** (`03:42:39Z`–`03:44:21Z`)
  - `An organization admin who is not a named operator was refused (HTTP 403 OPERATOR_FORBIDDEN).`
  - Closed admin routes (`/admin/set-role`, `/admin/set-user-password`, `/admin/create-user`, `/admin/remove-user`, `/admin/update-user`, `/admin/has-permission`) answered 404, and self-ban / self-impersonation were refused (400 / 403 `OPERATOR_FORBIDDEN`).
  - Session revocation cleared `usr_northline_only`'s active session, banning cleared sessions and refused email sign-in with 403 `BANNED_USER`, and unbanning restored sign-in.
  - Signing in as `Trial reviewer` (`usr_reviewer`) recorded `impersonatedBy: usr_operator`, `impersonatorName: Trial operator`, and a 1-hour expiry window, and refused nested impersonation, password change, and Better Auth / People API membership, team, and defined-role writes (403).
  - Uploading, confirming, taking back, reopening, and removing a temporary Prairie import while impersonating wrote `/api/v1/activity` entries naming `Trial operator` beside `Trial reviewer` for `UploadedAFile`, `ImportedItems`, `TookBackAnImport`, `ReopenedAnImport`, and `RemovedAnImport`, and `stop-impersonating` returned cleanly to `usr_operator`.
  - `Verified operator refusals, closed admin routes, session revocation, ban/unban, marked 1-hour impersonation guardrails, and activity attribution.`

Step 12 (`Admin`) now has hosted receipts for every check required by [SPEC.md](../SPEC.md) line 59 and moves to `done`.

## Teardown readback

Job [`150483597414`](https://github.com/beep-effect/inventory-import/actions/runs/48926157161/job/150483597414) downloaded artifact `trial-readback-48926157161-1` (ID `16595413767`, digest `sha256:ed4e01d14c523c74b31808dbe0a147c9df36c92d363ec09bf14eef86f4d77a80`), destroyed `auth-integration`, and ran `bun run --silent beep app auth trial-removed` on Cloudflare account `29979135c6a99c5286187fac6a73f005` and Neon organization `org-floral-mode-51795665`:

- Site Worker: `inventory-website-auth-integration` (`inventory-website-auth-integration.elpresidank.workers.dev`) — `Absent`
- Model Worker: `inventory-modelworker-auth-intzy6trmfngma7tebx3wsndu5j` — `Absent`
- D1 database: `a24671c6-448f-4881-999a-bc21f924afe4` — `Absent`
- Hyperdrive: `6215c5484c9e46d3b2ed19ff603c6836` — `Absent`
- Neon project: `wild-hat-90549640` (parent branch `br-rapid-sunset-awohmaxv`, child branch `br-wispy-grass-awmgvhpd`) — `Absent`
- `Verified removal of both Workers, D1, Hyperdrive, both Neon branches and the project; the stage had no widget.`
