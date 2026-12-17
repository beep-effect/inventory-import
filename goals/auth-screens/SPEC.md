---
type: Goal
title: Auth screens a person can find and finish
description: One settings page, a sign-in card that carries every step in place, mail on D1 previews, and the organization, device and consent screens the server already serves, ported from better-auth-ui's designs onto our schemas, machines, atoms and ui-sdk kit, in four pull requests.
status: done
from: explorations/auth-screens
---

# Auth screens a person can find and finish

Seeded on 2026-12-16 from the [brief](../../explorations/auth-screens/BRIEF.md), which Benjamin confirmed matches
([decision](../../explorations/auth-screens/decisions/2026-12-16-the-auth-screens-brief-matches.md)). His words are
in the [capture](../../explorations/auth-screens/CAPTURE.md); the research is in
[the exploration](../../explorations/auth-screens/README.md#research). [PLAN.md](PLAN.md) orders the work.

## Objective

A person reaches every capability the decisions name from a screen, and finishes it without a page load, a lost
box or an English sentence where Spanish is chosen. Concretely:

1. Sign-in is one card that carries every step: an address per signed-out view, the second factor as a step, code
   steps on the kit's one-time-code input that keep the typed address and count down to resend.
2. A fresh sign-in is asked in place, with the ways the account has, and the action is tried again.
3. One settings page, reachable with no organization, has Profile, Security, Sessions and Apps sections, each in
   the address. The avatar menu holds theme, language, sign out and a link to Settings.
4. A person who forgot their password resets it by emailed code on preview stages, and each code mail says what
   the code is for. Production's switch ships off.
5. Admins rename the organization and set up SSO on an organization page; People has views for people, teams and
   roles; the device and consent pages name the account and organization; an operator's session shows a banner
   with Stop.
6. Each rewritten flow is one `.state.ts` machine, every browser call to Better Auth goes through the driver, and
   each rewritten screen's words are in a catalogue with Spanish.

## Non-goals

No better-auth-ui package and no file copied as written; only `uqr` is added. No screen for API keys, OAuth
clients, billing, invitations or a person's name and picture. No operators page, unlinking a sign-in, turning the
authenticator off, notice mails, bottom sheets, email-first sign-in or type-to-confirm. No new law. No production
change goes live without Benjamin's release.

## Constraints

- Four pull requests, each releasable alone, in the order of the [plan](PLAN.md)
  ([decision](../../explorations/auth-screens/decisions/2026-12-16-one-goal-in-four-pull-requests.md)). Each names
  `goals/auth-screens`.
- Follow [the rules an auth screen obeys](../../explorations/auth-screens/research/08-the-rules-an-auth-screen-obeys.md):
  the file kinds and their laws, atoms only, the union's own match, `Redacted` secrets, words in catalogues.
  Sentences fixed by earlier decisions keep their words.
- Every screen change is seen on screen at 1440 × 900 and 390 × 844, on a D1 stage and on a PostgreSQL stage, or
  written "not seen" for the stage it could not reach. Controls a person taps on a phone are 44 px high.
- Each ported file names its better-auth-ui source in one line, and the access web package carries its `NOTICE`.
- A credential that must be stored is handed to an operator; this guest's 1Password route is read only.

## Acceptance

- [x] The driver returns a second factor asked, a fresh sign-in needed and a cancelled prompt as tagged cases beside
      `BetterAuthRefused`, and its tests cover each; no file of `packages/access/web/src` calls Better Auth around it.
- [x] Seen on screen: signing in with an authenticator moves to the code step in the same card; a wrong code, an
      expired code and a recovery code each read their own sentence; a refresh on any signed-out view keeps it.
- [x] Seen on screen: with a session older than a day, listing sessions asks for a fresh sign-in in place, and after
      it the list shows; a second account on the browser stays signed in and stays not active.
- [x] Seen on screen: the settings page opens at each section's address with no organization; a session is signed
      out alone; a password is changed; a consent is revoked and that application's next call is refused.
- [x] Seen on screen: authenticator enrolment shows a QR code a phone scans; new recovery codes replace the old ones,
      and an old one is refused; the authenticator-off route still answers as closed.
- [x] On a preview stage, a forgotten password is reset by emailed code, and the four code mails carry four subjects.
      Production's configuration has the D1 mail switch off.
- [x] Seen on screen: an admin renames the organization and adds an SSO connection whose domain is proved; People's
      three views each have an address; the device and consent pages name the account and organization; an
      operator signed in as someone sees the banner and Stop ends it.
- [x] Each rewritten flow is a `.state.ts` machine passing `bun run beep laws block-files`; each rewritten screen's
      catalogue has its Spanish filled, read on screen in Spanish.
- [x] Every dialog is centred at 1440 and 390 px, and no auth control a person taps on a phone is under 44 px.
- [x] `bun run check` passes on each pull request, and `history/` holds what was seen for each.

## Decisions

The [acceptance audit](history/2026-12-17-acceptance.md) records the [agreed substitutes](../../decisions/2026-12-17-auth-screens-acceptance-evidence.md) for the phone scan and hosted inbox reset. Both live checks remain unverified.

The packet's own decisions: `bun run beep decisions list explorations/auth-screens`. The product decisions, in the
root `decisions/`:

- [Sessions, change password and connected apps get screens](../../decisions/2026-12-16-sessions-password-and-connected-apps-get-screens.md)
- [Account settings are one page with sections](../../decisions/2026-12-16-account-settings-are-one-page-with-sections.md)
- [A fresh sign-in is asked in place](../../decisions/2026-12-16-a-fresh-sign-in-is-asked-in-place.md)
- [Fresh sign-in stays with the original account](../../decisions/2026-12-17-fresh-sign-in-binds-the-original-account.md)
- [A forgotten password is reset by mail on D1 stages too](../../decisions/2026-12-16-forgot-password-sends-mail-on-d1-stages.md)
  and [reaches previews now, production on release](../../decisions/2026-12-16-d1-mail-reaches-previews-now-and-production-on-release.md)
- [Each code mail says what the code is for](../../decisions/2026-12-16-each-code-mail-says-what-the-code-is-for.md)
- [The second factor is a step inside sign-in](../../decisions/2026-12-16-the-second-factor-is-a-step-inside-sign-in.md)
- [Each signed-out view has its own address](../../decisions/2026-12-16-each-signed-out-view-has-its-own-address.md)
- [An operator's session shows a banner with Stop](../../decisions/2026-12-16-an-operators-session-shows-a-banner-with-stop.md)
- [A person may replace their recovery codes](../../decisions/2026-12-16-a-person-may-replace-their-recovery-codes.md)
- [Device and consent pages name the account and organization](../../decisions/2026-12-16-device-and-consent-pages-name-the-account-and-organization.md)
- [An organization page for its name and SSO](../../decisions/2026-12-16-an-organization-page-for-its-name-and-sso.md)
- [People has views for people, teams and roles](../../decisions/2026-12-16-people-has-views-for-people-teams-and-roles.md)
- [A new-password box gives advice only](../../decisions/2026-12-16-a-new-password-box-gives-advice-only.md)
- [Linked sign-ins are shown read only](../../decisions/2026-12-16-linked-sign-ins-are-shown-read-only.md)
- [Ten sign-in details as recommended](../../decisions/2026-12-16-ten-sign-in-details-as-recommended.md)
