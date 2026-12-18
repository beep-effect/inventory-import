---
type: History
title: Step 7 runs T-17's shape on a real goal step on staging
description: On 2026-12-18 an agent proposed, a passkey signed and both clocks read goals/knowledge-surfaces#7 on staging, Blocked and then Cleared by correction, after four fixes the run turned up.
---

# Step 7 runs T-17's shape on a real goal step on staging

On 2026-12-18 (UTC), on staging at commit `b9acf8d5f`, an agent proposed a ruling on this goal's own step 7. Dana
Whitfield, the staging test administrator of `org_prairie`, signed it with an agent passkey. Two readings were then
taken: one before the correction was known and one after. The run follows T-17 from the
[product requirements](../../../explorations/federated-knowledge/capture/07-Product-Requirements.md): a work item is
recorded Blocked, a correction later says it cleared at an earlier effective time, and one effective time reads
Blocked or Cleared depending on what was known. Staging cannot set its own known clock back, so the
fixture's own dates (December 1 to 3, whole-day cutoffs) run in hosted CI in
`packages/knowledge/domain/test/AsOf.property.test.ts`. This run puts real clocks on the same steps.

## Set-up on staging

- The staging site variable `KNOWLEDGE_GITHUB_ORGANIZATION=org_prairie`, set 2026-12-17T19:09Z, makes the model
  Worker read this repository's goal plans for that organization. The GitHub token is the secret
  `KNOWLEDGE_GITHUB_TOKEN`, from `op://7gj26u2jtosev67q7vwgtpwu34/f2tmhrcamavp6m6cixy2x5beym/password`.
- The agent passkey on Dana's account was registered by the agent in the hidden browser. Its key is held in 1Password
  (`beep-dev-secrets`, item `h7d3rvjkzk547hituw2zllo5za`) and is loaded into a virtual authenticator for each
  signing ([decision](../../../explorations/federated-knowledge/decisions/2026-12-17-an-agent-passkey-on-the-staging-admin-signs-step-7.md)).
- One OAuth client, created by Dana with `knowledge:propose knowledge:read` and the device grant. Each scope was
  granted by the device flow and approved in her session.

## What the run turned up

Each fix merged through the gate before the next try:

1. [#2153](https://github.com/beep-effect/inventory-import/pull/2153): the staging deploy failed because the model
   Worker required `KNOWLEDGE_GITHUB_OWNER`. The knowledge sources are now chosen by the Worker's repository.
2. [#2155](https://github.com/beep-effect/inventory-import/pull/2155): the PostgreSQL stage answered 404 on the OAuth,
   device, MCP and JWKS routes. They are now served on every PostgreSQL stage
   ([decision](../../../explorations/federated-knowledge/decisions/2026-12-17-staging-serves-the-agent-grant-routes.md)).
3. [#2157](https://github.com/beep-effect/inventory-import/pull/2157): granted tokens were refused as `UnreadableGrant`,
   because that stage checked no bearer. It now verifies agent tokens on every PostgreSQL stage.
4. [#2158](https://github.com/beep-effect/inventory-import/pull/2158): "Accept and sign" hung, and the Workers runtime
   cancelled `/knowledge/accept`. A connection opened in one request was being reused in the next. The auth rows are
   now opened per request.

## What was seen

- `list-my-proposals` showed `ks7-blocked-1` Pending, and `get-work-item` read the step as `NotKnown`.
- The signing page for `ks7-blocked-1` read "goals/knowledge-surfaces#7 is blocked from Dec 17, 2026, 5:47 PM,
  waits on pull request 2,155. Reviewed at revision 0." It also showed the "No independent source" warning, the
  source "Pull request 2155 at 8c03f45fa492" (Author unknown) and "No check was recorded". After "Accept and sign"
  it read "Accepted and signed. The step now reads at revision 1." The Worker's log showed `/knowledge/accept` 200.
- The first try of the correction `ks7-cleared-1` (Cleared from 2026-12-18T01:00:16Z, `Changed`, no probe) was
  refused with 409 `NeedsProbe`. It was resent with the probe "pull request 2155 is Merged".
- The signing page for `ks7-cleared-1` read "goals/knowledge-surfaces#7 is not blocked from Dec 17, 2026, 7:00 PM,
  waits on pull request 2,155. Reviewed at revision 1." Under Checks it read "Pull request 2155: Merged, Holds",
  which is the site's own read of GitHub. After signing it read "Accepted and signed. The step now reads at
  revision 2."
- `get-work-item` at valid-at 2026-12-18T01:30Z:
  - With known-at 04:32:37Z, before the correction: `Blocked`, recorded 04:31:55Z.
  - With known-at 04:34:32Z, after it: `Cleared`, recorded 04:34:18Z, correction `Changed`, sentence "Not blocked".
- At valid-at 00:30Z, before the clearance, the read with known-at 04:34:32Z still says `Blocked`.
- A token holding only `knowledge:propose` was refused on a read with 403 `ScopeMissing`.
- `/knowledge/mcp` answered 401 without a grant. With the read token, `tools/list` named `GetWorkItem` and
  `ListMyProposals` only.

The screenshots are under `.scratch/shots/ks7/` (git-ignored).

## Not checked

- The hourly `ProbeRecheck` cron on staging. Its behaviour (one `Recheck` challenge, then `AlreadyChallenged`) is
  hosted CI's `packages/knowledge/host/test/ProbeRecheck.test.ts`.
- The Reject path and Return-and-sign on staging.
- Production: its `KNOWLEDGE_GITHUB_TOKEN` waits on a production release, which is Benjamin's.
