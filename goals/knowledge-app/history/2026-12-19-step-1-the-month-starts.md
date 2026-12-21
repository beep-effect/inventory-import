---
type: History
title: Step 1 starts the month on a local site
description: On 2026-12-19 a local site that keeps its store for the month served the knowledge routes, the device grant and the signing page, after two fixes, and an agent proposed goals/knowledge-app#3.
---

# Step 1 starts the month on a local site

The month runs on DankStation, with no deployed infrastructure
([decision](../../../explorations/federated-knowledge/decisions/2026-12-18-the-month-runs-locally.md)).

## The month's start

**The month starts on 2026-12-19.** The first real proposal reached the local store at 2026-12-19T00:14:37Z, so the
thirty days end on **2027-01-18**, when step 2 reads `GetReviewMeasures`.

## The site

- **Address:** `https://inventory-knowledge-month-1pky69m.localhost:2443`, reachable on DankStation only (the
  repository's Portless proxy listens on loopback). Portless derives the host from the checkout's path, so the
  address holds while the checkout stays where it is.
- **Checkout:** `~/YeeBois/opportunities/inventory-import/.claude/worktrees/knowledge-month`, a worktree on
  `origin/main` (detached) kept for the month. Its store is `.alchemy/state` and `.alchemy/local`: the local D1
  database and the model Worker's Durable Objects. Do not remove this worktree, or its `.alchemy/` folder, before
  step 2 has read the measures. Before updating, run `git fetch origin main` and `git status --short` in that checkout.
  Preserve any local changes to the running site. Once the checkout is clean and the fixes are on `origin/main`,
  run `git checkout --detach origin/main` there. Keep both store directories in place.
- **Service:** the systemd user unit `knowledge-month.service` (`~/.config/systemd/user/`), enabled, with
  `Restart=on-failure` and lingering on, so it starts at boot
  ([decision](../../../explorations/federated-knowledge/decisions/2026-12-19-the-month-site-runs-always-on.md)).
  It runs `op run --env-file packages/infra/env/knowledge-month.env.local -- bun run dev`. The git-ignored env file
  holds `KNOWLEDGE_GITHUB_ORGANIZATION=org_prairie` and the `op://` reference of the read-only `KNOWLEDGE_GITHUB_TOKEN`
  that goal 2's staging run used. `journalctl --user -u knowledge-month` is its log. The stack holds about 1.6 GiB.
- **Account:** Benjamin will sign rulings on the seeded admin of `org_prairie`, Dana Whitfield, with Benjamin's own passkey
  ([decision](../../../explorations/federated-knowledge/decisions/2026-12-19-the-month-signs-on-the-local-admin-account.md)).
- **Agents' grant:** one OAuth client, "Knowledge month agents" (client id `awcgxAqUEwXxVwpaPlKAadPJhGNDQXfM`, public,
  PKCE, `knowledge:propose knowledge:read`, the device grant), created by Dana. The agent requests a device code for
  those scopes and the resource `<site>/mcp`. Benjamin signs in as Dana in his own browser, selects
  `org_prairie`, checks the client and scopes, and approves the request. The agent completes the exchange
  at `oauth2/token` and uses the scoped grant. The token lasts one hour and has no refresh token.
  Benjamin keeps the admin session under his control throughout.

## What the local site needed

The question handed over from goal 2 was whether the local site, on D1, serves the agent grant routes and the
knowledge model at all. It does serve the routes: discovery, JWKS, device code, token, `/knowledge/mcp` (401
without a grant) and `/knowledge/sign/<id>` answered on the first start. Two things did not work, and the branch
`knowledge-app/local-month` fixes both:

1. **The device grant failed on D1.** `oauth2/create-client` and `device/code` answered 500. Better Auth's log line
   hid the cause; a diagnostic run (not kept) showed `D1_TYPE_ERROR: Type 'object' not supported for value
   'knowledge:propose,knowledge:read'`. The Relations v2 Drizzle adapter declares list and JSON support on every
   provider and hands the arrays to the columns as they are, and the D1 columns were plain `text`. The oauth tables'
   list and JSON columns and `deviceCode.resources` are now Drizzle `mode: "json"` columns. The tests use Better
   Auth's memory adapter, which is why this was never seen; staging used PostgreSQL.
2. **No passkey could be registered.** The D1 stage serves the passkey plugin only with the hosted review mailbox, so
   `passkey/generate-register-options` answered 404 and Settings showed no Passkeys panel. An HTTPS `*.localhost`
   site now serves passkeys (`localPasskeySite` in `packages/access/host/src/SignIn.route.ts`). A hosted D1 site is
   unchanged.

## What was seen

All on the local site, with both fixes in the month's checkout:

- `oauth2/create-client` as Dana: 201, the lists read back as arrays. The device flow then gave a Bearer token with
  `knowledge:propose knowledge:read`, expiring in 3600 seconds.
- `/knowledge/mcp` `tools/list` with that token named `GetWorkItem` and `ListMyProposals` only.
- `bun run beep knowledge list-my-proposals` printed `{"entries":[],"cursor":null}`.
- The agent's proposal, from this session (claude-code, `claude-opus-5-5`):
  `goals/knowledge-app#3` `Blocked`, `WaitsOnStep` knowledge-app step 2, valid from 2026-12-18T22:53:11Z (when the
  goal's seed merged), citing the plan row `knowledge-app#3` at `1551fbd251d8`. The site answered
  `{"proposalId":"ka3-blocked-1","digest":"954db907…"}`. `list-my-proposals` showed it `Pending`, with the plan row's
  digest `bddc3b1e…` read from GitHub and authorship `AuthorUnknown`; `get-work-item` read the step `NotKnown`.
- In the headless browser, Settings, Security showed "Passkeys", "No passkeys registered.", a "Passkey name" field
  and "Add passkey" after the second fix, and none before it.
- The signing page `/knowledge/sign/ka3-blocked-1` read "goals/knowledge-app#3 is blocked from Dec 18, 2026, 4:53 PM,
  waits on step knowledge-app#2. Reviewed at revision 0.", warned "No independent source", listed the source "Plan
  row knowledge-app#3 at 1551fbd251d8" (Author unknown) and "No check was recorded with this claim.", with "Reject…"
  and "Accept and sign".
- After the service restarted, the proposal was still there. A token issued before the restart was refused
  `UnreadableGrant` (one JWKS key, not rotated; not explained); a fresh device grant worked.

## Not done yet

- Only Benjamin registers his passkey and signs rulings. Keep the admin browser session under his control.
  Agents use scoped grants. An admin session can enroll a different authenticator, so an account match alone
  cannot identify the signer. Verify the credential used for the first ruling against Benjamin’s enrollment
  before counting it or closing step 1.
- Benjamin's passkey and his ruling on `ka3-blocked-1`. Two requests to register it reached nothing on the site
  (no request from his browser in its log), so step 1 stays open until the passkey row and the ruling are read back.

On December 21 at 06:43 CST, a read-only count in the running local site's D1 database found zero rows
in `passkey`. Enrollment remains pending. Keep the merge on hold until both the enrollment and the
first ruling have been read back and their credential IDs match.

## Not checked

- Hosted CI on the two fixes, and a test that drives the D1 adapter (the existing tests use the memory adapter).
- The `ProbeRecheck` cron on the local site.
