---
type: History
title: "Step 2: the agents' policy on a preview"
description: "Each preview's Access application gains a service-token policy beside its emails; seen on pull request 1759's preview with and without the token."
---

# Step 2: the agents' policy on a preview

## What changed

- `.github/workflows/ci.yml`: the Preview job reads `PREVIEW_AGENT_TOKEN_ID` from the `preview` environment.
- `packages/infra/src/Inventory.stack.ts`: where Access gates a stage and the token id is given, the Worker's Access
  application holds a second policy, `{ decision: "non_identity", include: [{ serviceToken: <id> }] }`, beside the
  `allow` policy of the emails. The deploy's summary says the stage opens "for the named emails and the agents' service
  token only, after Cloudflare Access".
- No apply of the repository's stack was needed: the secret was set in step 1
  ([decision](../decisions/2026-12-13-the-github-stack-apply-is-held-for-benjamin.md)).

## Seen on a preview

Pull request 1759's preview, `pr-1759`, deployed by CI run 49077851690 at `17a492d3c`, read on 2026-12-13 about 06:55
UTC with `curl`, the token's client id and secret read from 1Password through `op run` and never printed:

| Request | Answer |
| --- | --- |
| `GET /`, no headers | 302 to the previews' Access login (`…cloudflareaccess.com`) |
| `GET /` with `CF-Access-Client-Id` and `CF-Access-Client-Secret` | 200, the app's page (`<title>Inventory import</title>`) |
| `GET /` with the client id and a wrong secret | 401 |

The email gate is unchanged for people, and the token passes Access only; the app's own sign-in still asks for a test
account.
