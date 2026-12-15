---
type: Decision
title: "Move CIMD out of better-auth-plugins to its own follow-up goal"
date: 2026-12-14
state: answered
chose: benjamin
asked: dialog
decides: goals/better-auth-plugins#16
options:
  - "Move CIMD out to its own follow-up goal"
  - "Design and build the guarded Worker transport now inside Step 16"
  - "Keep CIMD holding Step 16 and better-auth-plugins open"
recommended: "Move CIMD out to its own follow-up goal"
answer: "Move CIMD out to its own follow-up goal"
supersedes:
  - "decisions/2026-12-05-cimd-waits-for-a-worker-transport"
---

# Move CIMD out of better-auth-plugins to its own follow-up goal

I chose; the agent recommended the same.

## Question

Device Authorization in [better-auth-plugins](../goals/better-auth-plugins/SPEC.md) Step 16 already has its hosted proof (`trial-device`) and expired-code test (`DeviceGrant.slow.test.ts`). Only Client ID Metadata Document (CIMD) keeps [Step 16](../goals/better-auth-plugins/PLAN.md) open, because under [the December 5 decision](./2026-12-05-cimd-waits-for-a-worker-transport.md) Better Auth only fetches metadata via Node `fetch` while Workers require an allowlisted, no-redirect transport that does not exist yet. Should CIMD move out to its own follow-up goal, be designed and built now inside Step 16, or continue holding `better-auth-plugins` open?

## Answer

Move CIMD out to its own follow-up goal. Step 16 closes now on the proven Device Authorization checks, unblocking `goals/better-auth-plugins` to close as soon as Steps 9 and 18–20 finish. CIMD will get its own dedicated goal once a guarded, no-redirect Worker transport is designed.

## Rationale

Device Authorization is production-ready and proven independently of CIMD, whereas building an SSRF-safe Worker fetch transport for arbitrary external metadata documents is distinct infrastructure that should not stall closing `better-auth-plugins`.

- **Rejected — Design and build the guarded Worker transport now inside Step 16:** Expands `better-auth-plugins` with a bespoke fetch/SSRF security transport before closing already-complete authentication plugins.
- **Rejected — Keep CIMD holding Step 16 and better-auth-plugins open:** Leaves the active goal slot occupied indefinitely while all remaining capabilities finish.

## How to reverse

Record a new decision bringing CIMD back into `goals/better-auth-plugins#16` before `goals/better-auth-plugins` closes, or open the follow-up CIMD transport goal directly.
