---
type: History
title: "Google One Tap, unapproved Google refusal and Microsoft sign-in on the integration stage"
description: "Step 9 live Chrome callbacks, Neon account and session counts, remaining Microsoft address check and teardown status."
---

# Live social sign-ins on December 15

[Benjamin chose to run the trial](../decisions/2026-12-15-the-integration-stage-is-stood-up-now-for-the-live-sign-ins.md)
on the dedicated `auth-integration` stage. The local run `local-20261215-step9`, attempt 1, deployed
`a479aec0528c652a8ed7a70fb5169a87aaa199f8` after checking provider ownership and stage availability.
The browser used `inventory-website-auth-integration.elpresidank.workers.dev`. All times below are UTC.

## What Chrome and the stored records showed

Before sign-in, Neon held 11 users, four accounts and no sessions. The two hand-signed Prairie members were verified.
The following observations pair Cloudflare invocation logs with read-only PostgreSQL reads and Benjamin's browser report.

| Time | Browser and route | Stored result |
| --- | --- | --- |
| 18:07:40 | Google One Tap returned HTTP 200 on `/api/auth/one-tap/callback`. Chrome showed Prairie with viewer access. | One `google` link and one active session for `usr_google_member`, the same member as the [earlier Google OAuth sign-in](2026-12-09-google-and-entra-hand-sign-in.md). |
| 18:08:24 and 18:09:19 | The second, unapproved Google account returned through `/api/auth/callback/google` with HTTP 302. Inventory displayed “That provider did not sign you in.” One Tap also returned HTTP 401 in that profile. | Counts stayed at 11 users, five accounts and one session. The only Google link and session belonged to the approved member. |
| 18:10:48 | Microsoft returned through `/api/auth/callback/microsoft` with HTTP 302. Benjamin confirmed the work account signed in. | One `microsoft` link and one active session for `usr_entra_member`. |

The final read of `user`, `account` and `session` returned 11 users, six accounts and two active sessions.
Only one Microsoft address was presented. [Benjamin kept Step 9 open](../decisions/2026-12-15-keep-the-live-microsoft-address-check-open.md)
for the same provider identity to return with a different address. The automated case in
[SocialSignIn.slow.test.ts](../../../packages/access/host/test/SocialSignIn.slow.test.ts) remains separate evidence.

## Removal readback

The deployment receipt identified Cloudflare preview account `29979135c6a99c5286187fac6a73f005` and free Neon
organization `org-floral-mode-51795665`. No Turnstile widget was provisioned. No cost measurement was available.

Alchemy removed seven resources before Cloudflare returned HTTP 500, code 10013, on the site Worker.
After checking the recorded IDs, the project owner, branch ancestry and Worker bindings, the operator removed the
isolated stores through their provider APIs. Neon project `sparkling-frog-84667307` (parent `br-silent-grass-aqkupupf`,
child `br-green-bread-aqd2f8zn`), D1 `422cbba1-234d-4f03-a661-95741a98965d` and Hyperdrive
`8a6eb51dc651468d9be78057bc0cdc34` each returned HTTP 404. Cloudflare accepted deletion of model Worker
`inventory-modelworker-auth-intenhsyv33wdry6sc7liraqkad`.

The site Worker `inventory-website-auth-integration` remains present. The `trial-removed` check failed on that Worker.
Keep the stage reserved until Alchemy finishes destruction and the original receipt passes `trial-removed`.

### Public access blocked at 18:25 UTC

Cloudflare confirmed the model Worker was absent (10007). The site Worker still served both the app and
`/api/v1/identity/session` at 18:23 UTC. Retrying deletion and disabling its workers.dev route both returned
HTTP 500 with Cloudflare error 10013 (deletion Ray ID `a6a77d5bd88319ca-MSP`).

A temporary Cloudflare Access application named `Inventory auth-integration teardown 20261215` now covers the
site Worker and its version previews by immutable Worker ID, with zero allow policies. Anonymous GET requests
to both paths returned HTTP 302 to Cloudflare Access on both the main trial hostname and the active version's
`93c0e064-` preview hostname. No application HTML or session response was returned to those requests.

### Cloudflare support case 02491507

At 18:40:23 UTC the retry confirmed the original Worker ID and active version before requesting deletion by ID.
Cloudflare again returned HTTP 500 with code 10013 (Ray ID `a6a793918f749181-MSP`). Access still covered
the Worker and its version previews with zero allow policies. Both hosts redirected anonymous requests to
the application and the session API to Access.

Following [Benjamin's decision to open a case](https://github.com/beep-effect/inventory-import/blob/fffd189f2921c5d726bb62a785d4369318097a46/goals/better-auth-plugins/decisions/2026-12-15-a-support-case-is-opened-for-the-stuck-stage-worker.md),
we filed [Cloudflare case 02491507](https://www.support.cloudflare.com/s/case/500j2000003fycqAAA/workers-api-10013-error-prevents-deleting-stuck-worker)
on the preview account at priority P3. The portal showed `New` at 18:48 UTC. The case asks Cloudflare to remove
only the stuck trial Worker or repair the deletion failure. It includes three deletion Ray IDs and the failure
to disable the workers.dev route. No billing changes were requested or made.

Keep the Access restriction and Alchemy state intact pending Cloudflare's reply. Before reusing the hostname,
confirm the original Worker is gone, remove only the trial Access application, reconcile the original Alchemy
state and run `trial-removed` with the saved receipt.
