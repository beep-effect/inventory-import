---
type: History
title: "Run the hosted authentication trial"
description: "Operator steps and the observations needed for the storage adoption decision."
---

# Run the hosted authentication trial

The agent runs the access trial in the preview account after hosted CI and Preview pass on the same commit in #1042. Benjamin authorized one metered access trial on the existing subscription. Benjamin subsequently authorized [one metered inbox trial](../../../explorations/better-auth/decisions/2026-12-04-allow-metered-inbox-trial.md) on the same subscription. Confirm the preview account, free Neon organization and applicable entitlements before provisioning. [Trial authorization](../../../explorations/better-auth/decisions/2026-12-04-run-dedicated-trial-after-ci.md) · [Operating authority](../../../docs/operations.md) · [Inbox and cleanup scope](../../../explorations/better-auth/decisions/2026-12-04-free-capacity-hosted-trial.md)

The [hosted access receipt](2026-12-05-access-trial-receipt.md) records the two applies, independent sessions, revocation, saved decision and provider readbacks.

## Run access first on the dedicated Worker address

Benjamin chose [access before email](../../../explorations/better-auth/decisions/2026-12-04-test-access-before-email.md). The `auth-access` stage owns its two Workers, D1 roster and Neon project. Its website uses the preview account’s Worker address. The model is private. Ordinary PR previews and the separate `auth-integration` inbox stage have their own resources.

1. Confirm the preview account and the free Neon organization. Benjamin authorized [one metered access trial on the existing preview subscription](../../../explorations/better-auth/decisions/2026-12-04-allow-metered-access-trial.md). Record the billing period before the trial. Load the preview provider credentials, `AUTH_INTEGRATION_NEON_ORG` and a random private `AUTH_INTEGRATION_SCIM_TOKEN`. Keep both fixture passwords in separate 1Password fields. The access stage needs no DNS zone, recipient or sender.
2. Plan and apply `--stage auth-access --profile inventory-preview`. Record the deployed commit and IDs, then repeat the apply. Retain the stack’s `authSiteWorker` as `AUTH_INTEGRATION_SITE_WORKER`; copy the project, branch, parent, roster and Hyperdrive IDs using the table below. Record the stage URL.
3. Run `bun run beep app auth trial --access-only` to verify the public Worker route, its access-only marker, the private model binding and the two database bindings. For fixture preparation, load `AUTH_INTEGRATION_DANA_PASSWORD` and `AUTH_INTEGRATION_REVIEWER_PASSWORD`, each at least twenty characters. Run `bun run beep app auth trial --access-only --prepare`. Both accounts are synthetic. Preparation preserves previously removed memberships.
4. Sign Dana in by password as `dana@inventory-trial.invalid` in two browser profiles. Use Prairie in one and Northline in the other. Sign in the reviewer as `reviewer@inventory-trial.invalid` in a third. Exercise the directory, both open sessions, the draft and the live update using the procedure below, substituting the observed Worker origin for the custom hostname. Record all outcomes, timings and actual resource disposition.
5. Run inbox delivery on the separate `auth-integration` stage using the selected sender procedure below. Review the two stages’ receipts together before the broader adoption decision.

## Run the inbox trial with the existing Resend domain

Benjamin chose [Resend for this trial](../../../explorations/better-auth/decisions/2026-12-04-resend-for-hosted-inbox.md) and [one metered deployment](../../../explorations/better-auth/decisions/2026-12-04-allow-metered-inbox-trial.md). Use the `auth-integration` stage in `inventory-preview`. Resend must report a verified domain with sending and receiving enabled. Reserve one unique synthetic address under it. Read the incoming message through the receiving API using the operator credential.

Use a separate Resend key restricted to `sending_access` and the verified domain ID. Store the issued credential in 1Password and pass it privately as `AUTH_INTEGRATION_RESEND_SEND_KEY`. Set `AUTH_INTEGRATION_RESEND_FROM` to the sender and `AUTH_INTEGRATION_MAILBOX` to that one recipient. Use the usual Neon organization, scoped SCIM credential and reviewer password. The operator's management credential stays outside both Workers.

Plan and deploy the stage with Alchemy. In this mode the site uses its public `workers.dev` origin. The site receives the sender, recipient restriction and sending credential. The model has only its private service route and database bindings. Read the first and second apply outputs. Supply `AUTH_INTEGRATION_SITE_WORKER` from `authSiteWorker` and the project, branches, Hyperdrive and D1 IDs below. Run `bun run beep app auth trial` and then `bun run beep app auth trial --prepare` with the same Resend settings. Use the email and browser procedure below. Count delivery only when the message is readable in the controlled inbox.

Destroy the dedicated stage after collecting the observations and revoke the trial's scoped Resend key. Check that the shared verified Resend domain still has sending and receiving enabled. Native Cloudflare Email has its own procedure below.

## Deploy and verify native Cloudflare Email

The [state-store upgrade](https://github.com/beep-effect/inventory-import/pull/1046) landed on main as `8e1fb7b0b`. The trial branch integrated it in `ecb32cd3a`. Use the commit whose own hosted Preview succeeds in [the trial PR](https://github.com/beep-effect/inventory-import/pull/1042).

1. Load the preview account’s Alchemy profile, scoped Cloudflare and Neon credentials, `AUTH_INTEGRATION_ZONE`, `AUTH_INTEGRATION_NEON_ORG`, the verified `AUTH_INTEGRATION_MAILBOX`, and a private random `AUTH_INTEGRATION_SCIM_TOKEN` through the operator’s private environment. Use the same token on the second apply. The fixture uses a separate private `AUTH_INTEGRATION_REVIEWER_PASSWORD` of at least twenty characters for the second administrator. Keep the session free of shell tracing.
2. Run `bunx alchemy plan --stage auth-integration --profile inventory-preview`. Check the organization, synthetic parent, child branch, D1, Hyperdrive, sender, public site and private model Worker. The PostgreSQL migration applies only on the child. Confirm sender verification and DNS readiness in Cloudflare.
3. Run `bunx alchemy deploy --stage auth-integration --profile inventory-preview`. Copy its six nonsecret resource IDs to the operator environment as shown below. Keep the first set of IDs.
4. Run `bun run beep app auth trial`. It uses Distilled to look up the live custom domain and its Worker, follows the private model service binding, checks both Workers’ database IDs, compares the email restriction to the intended recipient and checks the Hyperdrive origin against Neon’s child-branch endpoint. In the site’s observed Cloudflare zone it reads the sending subdomain by its deployed ID. The command reports success when the expected sender is enabled and message previews are off. If DNS is still pending, repeat the readback after validation.
5. Repeat the Alchemy plan and apply using the same inputs and run the readback again. Record both sets of IDs, the sender state and any changes. Once the bindings match, run `bun run beep app auth trial --prepare`. A repeat leaves existing credentials and removed memberships as they are.

| Stack output | Operator environment variable |
| --- | --- |
| `authProjectId` | `AUTH_INTEGRATION_PROJECT_ID` |
| `authBranchId` | `AUTH_INTEGRATION_BRANCH_ID` |
| `authParentBranchId` | `AUTH_INTEGRATION_PARENT_ID` |
| `authRosterId` | `AUTH_INTEGRATION_ROSTER_ID` |
| `authHyperdriveId` | `AUTH_INTEGRATION_HYPERDRIVE_ID` |
| `authSenderId` | `AUTH_INTEGRATION_SENDER_ID` |

The CLI reads `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` and `NEON_API_KEY` from the same private environment. The domain is `auth-integration.<zone>`. The controlled recipient signs in as Dana. The second administrator signs in as `reviewer@inventory-trial.invalid` using the private reviewer password. Keep each account in its own browser profile.

## Exercise the directory and both sessions

1. In the site, enter the verified recipient under **Email for a sign-in code** and press **Email me a code**. Record inbox arrival and time. Redeem the code in that browser, verify the account opens Prairie, then open People and an import review. Try the used code in another profile and record its refusal. Request a further code, wait past five minutes and record its refusal. An unknown synthetic address must get the neutral request response and create no account. Keep codes, mailbox addresses and cookies out of the evidence.
2. Sign Dana in to a second browser profile and switch it to Northline. In a third profile sign the reviewer in to Prairie. Use a small test CSV to make a draft and retain one saved review decision attributable to Dana. Record the stable import and member IDs and the initial item and Activity counts.
3. Send a directory user and the mapped group to the site's SCIM route. In the operator shell the following function passes the credential through standard input to curl. Capture only the successful user resource ID. Keep the terminal private.

```bash
trial_origin="https://auth-integration.${AUTH_INTEGRATION_ZONE}"
scim_request() {
  printf 'Authorization: Bearer %s\n' "$AUTH_INTEGRATION_SCIM_TOKEN" |
    curl --silent --show-error --fail --header @- --header 'Content-Type: application/scim+json' \
      --request "$1" --data "$3" "$trial_origin/api/auth/scim/v2/$2"
}
user_body='{"schemas":["urn:ietf:params:scim:schemas:core:2.0:User"],"externalId":"employee-1","userName":"directory-user@example.test","emails":[{"value":"directory-user@example.test","primary":true}]}'
trial_user=$(scim_request POST Users "$user_body" | jq -er '.id')
group_body=$(jq -nc --arg user "$trial_user" '{schemas:["urn:ietf:params:scim:schemas:core:2.0:Group"],externalId:"inventory-viewers",displayName:"Inventory viewers",members:[{value:$user}]}')
scim_request POST Groups "$group_body" | jq '{id,displayName}'
```

4. Verify that the assigned role reaches People, the model and Activity. Keep Dana’s review open. Disable Prairie’s assignment and repeat the same PATCH once.

```bash
removal='{"schemas":["urn:ietf:params:scim:api:messages:2.0:PatchOp"],"Operations":[{"op":"replace","path":"active","value":false}]}'
scim_request PATCH "Users/$trial_user" "$removal" | jq '{id,active}'
scim_request PATCH "Users/$trial_user" "$removal" | jq '{id,active}'
```

5. From Dana’s original Prairie browser, attempt the next read and Confirm. From the reviewer’s browser, change the open draft to trigger its next live update. Record the site and private model responses, any update Dana received and whether inventory changed. In Northline perform an authorized operation with the session already open. The reviewer must still resolve Dana’s original member ID and saved decision. Record the single removal Activity entry, role, write counts and both organizations’ observed outcomes.
6. Use browser Network timings for the current-session request and the proxied model read before and after revocation. Record route, state, number of samples and milliseconds. Export only timings and statuses. Capture any 503 or unexpected response as a failed observation.

## Close and decide

The operator destroys the named integration stage using `bunx alchemy destroy --stage auth-integration --profile inventory-preview` after comparing its resource list with the two readbacks. Verify that the two Workers, custom domain, D1, Hyperdrive, sending subdomain and dedicated Neon project and branches are gone. Confirm the operator’s pre-existing mailbox, zone and accounts still exist. Retire the trial credential and reviewer password. Record the measured spend or pending billing, and the time and outcome of each teardown check.

Record the nonsecret evidence for deployment, repeat apply, inbox arrival and redemption, the two sessions, review and audit history, latency, costs and teardown. State each outcome explicitly. Benjamin then chooses adopt, revise or stop. Production changes and additional plugins have separate decisions. [Goal acceptance](../SPEC.md)
