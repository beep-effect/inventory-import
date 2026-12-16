---
type: Decision
title: "Credit Sso.slow.test.ts for TXT-record admission alongside hosted pending-domain and verify-domain refusals"
date: 2026-12-12
state: answered
chose: orchestrator
asked: delegated
options:
  - "Credit Sso.slow.test.ts for TXT-record admission alongside hosted pending-domain and verify-domain refusals"
  - "Hold Step 13 doing until Benjamin authorizes a live DNS TXT record"
recommended: "Credit Sso.slow.test.ts for TXT-record admission alongside hosted pending-domain and verify-domain refusals"
answer: "Credit Sso.slow.test.ts for TXT-record admission alongside hosted pending-domain and verify-domain refusals"
decides: goals/better-auth-plugins#13
---

# Credit `Sso.slow.test.ts` for TXT-record admission alongside hosted pending-domain and verify-domain refusals

**Question.** How should the `"a TXT record admits it"` acceptance check for `Domain verification` in [SPEC.md](../SPEC.md) line 62 be evidenced for Step 13 (`goals/better-auth-plugins#13`) given that creating a DNS TXT record on a live domain is a hard stop in `SPEC.md` Non-goals and [Prairie's Entra SSO providers on the integration stage](../history/2026-12-09-entra-sso-registration.md)?

**Answer.** Credit Sso.slow.test.ts for TXT-record admission alongside hosted pending-domain and verify-domain refusals, chosen by the orchestrator under Benjamin's delegation while he is away.

**Rationale.** Live DNS TXT record creation on a real domain is a hard stop. Following the Step 16 precedent ([Credit DeviceGrant.slow.test.ts for expired device-code refusal while CIMD waits](2026-12-11-credit-slow-test-for-device-code-expiry.md)), Step 13 proves pending-domain refusals (`401` on `POST /api/auth/sign-in/sso` and `POST /api/auth/sso/saml2/sp/acs/<provider>`), live `POST /api/auth/sso/verify-domain` failure on the deployed Cloudflare Worker (`502 DOMAIN_VERIFICATION_FAILED`), stage-only admission via `markVerified`, and `409 DOMAIN_VERIFIED` re-verification refusal in hosted `trial-sso`, while crediting `packages/access/host/test/Sso.slow.test.ts` for mocked TXT resolution moving `POST /api/auth/sso/verify-domain` from `502` to `204` and `409`.

**Conditions.**

1. Record the held hosted-TXT gap explicitly in the Step 13 history note beside CIMD, Stripe, and Dub: hosted TXT admission is not proven live and remains held for Benjamin.
2. `markVerified` must remain strictly a stage-only trial CLI database write against the verified Neon integration branch, never an HTTP route or anything reachable in the application Worker.

**Reversal.** When Benjamin returns and authorizes a live DNS TXT record on a controlled domain, hosted `trial-sso` can publish the verification token as a TXT record and complete `POST /api/auth/sso/verify-domain` (`204`) live on the integration stage.
