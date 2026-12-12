---
type: Decision
title: "Allow Google GIS in public/_headers and COOP same-origin-allow-popups"
date: 2026-12-12
state: answered
chose: orchestrator
asked: delegated
options:
  - "Allow Google GIS in public/_headers and COOP same-origin-allow-popups"
  - "Keep public/_headers closed and hold Google One Tap for Benjamin"
recommended: "Allow Google GIS in public/_headers and COOP same-origin-allow-popups"
answer: "Allow Google GIS in public/_headers and COOP same-origin-allow-popups"
decides: goals/better-auth-plugins#9
---

# Allow Google GIS in `public/_headers` and COOP `same-origin-allow-popups`

**Question.** How should `apps/inventory/public/_headers` handle Google Identity Services (GIS) required by Google One Tap on top-level SPA pages under [SPEC.md](../SPEC.md) line 45?

**Answer.** Allow Google GIS in public/_headers and COOP same-origin-allow-popups, chosen by the orchestrator under Benjamin's delegation while he is away.

**Rationale.** The approved SPEC includes Google One Tap (`oneTap` / `oneTapClient`). Live header inspection confirms that Google's `/gsi/client`, `/gsi/style`, and `/gsi/iframe/select` endpoints return `Cross-Origin-Resource-Policy: cross-origin` (and `/gsi/iframe/select` sends `Cross-Origin-Embedder-Policy: require-corp`), so narrowing `public/_headers` for GIS leaves `Cross-Origin-Embedder-Policy: require-corp`, `Cross-Origin-Resource-Policy: same-origin`, `X-Frame-Options: DENY`, `frame-ancestors 'none'`, and all API headers in `apps/inventory/src/server/Security.rules.ts` untouched.

**Conditions.**

1. **(a) Strict narrowing:** Allow only `https://accounts.google.com/gsi/client` in `script-src`, `https://accounts.google.com/gsi/style` in `style-src`, `https://accounts.google.com/gsi/` in `frame-src` and `connect-src`, and `Cross-Origin-Opener-Policy: same-origin-allow-popups` on static HTML/SPA responses in `apps/inventory/public/_headers`. Use no `'unsafe-inline'` or `'unsafe-eval'` in `script-src`, no wildcard hosts, and no bare `https:`. Leave `COEP: require-corp`, `CORP: same-origin`, `X-Frame-Options: DENY`, `frame-ancestors 'none'`, and `apps/inventory/src/server/Security.rules.ts` / `ApiResponse.rules.ts` unchanged.
2. **(b) Automated pinning check:** Add a unit test in `apps/inventory/test/server/Security.test.ts` that pins the exact `Content-Security-Policy` and `Cross-Origin-Opener-Policy` header values in `apps/inventory/public/_headers` so any later widening fails CI.
3. **(c) Document in security standard:** Document the exception in `docs/standards/security.md` with the reason, why SRI cannot pin `/gsi/client`, and how to reverse it if One Tap is dropped.
4. **(d) Note production rollout:** Record in the Step 9 history receipt that production will carry this header change on its next release, which requires Benjamin's authorization.

**Reversal.** Remove the `https://accounts.google.com/gsi/*` entries from `apps/inventory/public/_headers`, restore `Cross-Origin-Opener-Policy: same-origin`, update the pinning test in `apps/inventory/test/server/Security.test.ts` and `docs/standards/security.md`, and remove `googleOneTap` from `packages/access/host/src/SocialSignIn.config.ts` and `googleOneTapPrompt` from `packages/access/web/src/SignIn/`.
