---
type: History
title: Auth screens acceptance on main
description: Evidence for the ten checks after the four feature pull requests merged, including the limits of the browser runs.
---

# Auth screens acceptance on main

I checked the ancestry of `b968ef74fe` on main. It contains the sign-in card (#2103, `fd3c55e092`),
settings (#2117, `c2cbb57ad5`), preview mail (#2125, `507de78ae0`) and organization screens
(#2137, `b968ef74fe`), including the approved head `59377fb04e`.

## Checks in specification order

1. The [driver tests](../../../packages/drivers/better-auth/test/BetterAuthClient.outcomes.test.ts)
   exercise SecondFactorAsked, FreshSignInNeeded, PromptCancelled and refusals. The only remaining
   `/api/auth` reference in access web displays the SSO callback address. The browser calls go through the driver.
2. [Sign-in](2026-12-17-sign-in.md) kept all eight signed-out addresses after reload. With stubbed
   second-factor answers, the same card distinguished wrong, expired and used recovery codes in both languages.
3. [Settings](2026-12-17-settings.md) records a 25-hour-old D1 session, a 403, an in-place prompt,
   one successful retry and the other remembered account remaining inactive.
4. The same run covered all four addresses without an organization, single-session removal and password change.
   Browser grants were stubbed. The host integration test saw the next MCP call refused after revocation.
5. ZBar decoded the complete provisioning URI at both viewport sizes. A physical phone scan was not seen.
   The [authenticator test](../../../packages/access/host/test/Authenticator.slow.test.ts) rejected an old
   code after rotation, accepted a new one and kept the disable route closed.
6. [Mail](2026-12-17-mail.md) used migrated D1 and a synthetic mailbox. A reset succeeded once.
   [Delivery tests](../../../apps/inventory/test/server/TrialMail.test.ts) checked four subjects and the
   production exclusion. A hosted preview inbox reset was not seen. The preview environment and repository
   secret listings lacked AUTH_PREVIEW_FROM and AUTH_PREVIEW_RESEND_KEY. No sender or live deployment changed.
7. [Organization](2026-12-17-organization.md) covers the rename and restore, three People addresses,
   account and organization on both approval pages and Stop. The browser used stubbed SSO, DNS and operator
   replies. A real Better Auth session returned to the operator in the host test.
8. The card, code, fresh proof, settings, team, role, domain and grant machines live in state modules.
   The four screen reports record the Spanish readings. Shared table and shell labels outside the rewritten
   catalogues still include English. PostgreSQL screens were not seen.
9. The reports give dialog centres at 1440 × 900 and 390 × 844 and the phone control measurements.
   The final review found two additional dialogs with default controls.
10. The four reports above preserve what each feature branch showed. On merged main, 43 slow host tests
    passed across authenticator, D1 codes, email flows, OAuth, operators and sign-in codes.

## Closing note

All four feature branches passed the full check. Sign-in passed 905 tasks, settings, mail and organization
each passed 912. To verify the settings result I checked out its final head `d14956058e` separately and ran
the full check again. The merged code at `b968ef74fe` passed all 912 tasks too.

The [acceptance decision](../../../decisions/2026-12-17-auth-screens-acceptance-evidence.md) accepts the
decoder, host and mailbox tests for items 5 and 6. A physical phone scan and hosted preview inbox delivery
remain unverified. A preview still needs an operator to configure its sender before live delivery can work.

The phone check on the sign-in card alone missed the separate demo dialog. In Chromium on local D1 I
mounted the actual demo and unsaved-work dialogs with sample counts. The demo close control was 16 px
and both dialogs had 36 px controls. I replaced the small close control with Cancel and used the kit's
touch buttons. The first Spanish desktop pass showed one sign-out action extending past the dialog edge,
so the footer now wraps.

I repeated both dialogs in English and Spanish. At 1440 × 900 their centres rounded to (720, 450).
At 390 × 844 both centred at (195, 422). Every button and input measured 44 px high and stayed inside
the dialog. The sign-out warning read “2 archivos no cargados, 1 decisión no guardada”. A stubbed successful
demo request showed “Revise su correo electrónico” and a 44 px Listo button. No message was sent.
