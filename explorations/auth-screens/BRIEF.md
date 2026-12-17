---
type: Brief
title: Auth screens a person can find and finish
description: One settings page, a sign-in card that carries every step in place, mail on D1 previews, and the organization, device and consent screens the server already serves, ported from better-auth-ui's designs onto our schemas, machines, atoms and ui-sdk kit.
---

# Auth screens a person can find and finish

[Approved by Benjamin](decisions/2026-12-16-the-auth-screens-brief-matches.md) on 2026-12-16, after he answered every open question by dialog; `bun run beep decisions list
explorations/auth-screens` lists the packet's decisions, and the product decisions are the root
`decisions/2026-12-16-*` files that name `decides: explorations/auth-screens`. The research is in
[research/](README.md#research).

## Problem

The server serves sessions, a password change, consents, linked sign-ins, recovery codes, SSO setup and
renaming an organization, and no screen reaches any of them
([report 01](research/01-our-auth-surface.md)). Every account setting is one of seven dialogs in a menu of
fifteen items, which nobody can link to and a person in no organization cannot open. Each step that takes a
code is a bare box whose "Request another code" drops the typed address, and the second factor is a page load
outside the sign-in card ([report 03](research/03-better-auth-ui-signing-in.md)). A person who forgot their
password has no way back on production or a preview. Adding or switching an account ends on "We could not
tell who you are", every dialog opens in the top-left corner, and on a phone no auth control is 44 px high
([report 02](research/02-our-screens-seen.md)). The code underneath has four ways to call Better Auth, four
copies of the email-code step, no state machine and words outside the catalogues, with Spanish empty
([report 08](research/08-the-rules-an-auth-screen-obeys.md)).

better-auth-ui has worked designs for most of this. Its code cannot come over: it rests on React state hooks,
TanStack Query and shadcn markup, and its Effect variant draws with `effect/ui` and pins Effect 4.2.0
([report 06](research/06-better-auth-ui-in-effect.md)). Its layouts, states, words and a few pure rules are
ported by hand ([decision](decisions/2026-12-16-port-by-hand-to-our-standards.md)).

## Appetite

One goal in four pull requests, each releasable alone
([decision](decisions/2026-12-16-one-goal-in-four-pull-requests.md)): sign-in first, then settings, then
mail, then the organization's screens. Production gets the D1 mail change switched off until Benjamin
releases it. The goal stops at the capabilities the decisions name; anything else found on the way is
written down for a later decision, not built.

## Sketch

**The browser driver says outcomes, not only refusals.** `BetterAuthRefused` keeps its sentence per code.
Tagged cases are added for a second factor asked, a fresh sign-in needed and a prompt the person cancelled
([decision](decisions/2026-12-16-the-driver-adds-outcomes-beside-its-refusals.md)). Screens match them with
the union's own match. Every Better Auth call from the browser goes through the driver, so the four call
paths become one.

**Each rewritten flow is one machine**: a `<Stem>.state.ts` exporting `State`, `Message`, `Intent`,
`initial` and `update`, read whole, with atoms running its intents
([decision](decisions/2026-12-16-flows-the-port-rewrites-become-state-machines.md)). Sign-in with its second
factor, a code step (one machine for sign-in, reset, address check and address change), the fresh sign-in,
authenticator enrolment and new recovery codes. better-auth-ui's EffectCN `Phase`/`Message`/`update` machines
are the reference.

**Sign-in is one card that carries every step.** Each signed-out view has its own address, and a return
address is followed only on the same origin
([decision](../../decisions/2026-12-16-each-signed-out-view-has-its-own-address.md)). After a correct password,
the card moves to the code step and offers only the methods the account has
([decision](../../decisions/2026-12-16-the-second-factor-is-a-step-inside-sign-in.md)). A code step uses the
kit's one-time-code input, keeps the typed address, says it back in its conditional sentence, and counts down
to resend from Better Auth's `X-Retry-After`. The ten details hold
([decision](../../decisions/2026-12-16-ten-sign-in-details-as-recommended.md)).

**A fresh sign-in is asked in place**: a prompt over the page with the ways the account has, after which the
action is tried again ([decision](../../decisions/2026-12-16-a-fresh-sign-in-is-asked-in-place.md)).

**One settings page** ([decision](../../decisions/2026-12-16-account-settings-are-one-page-with-sections.md)),
reachable with no organization, its section in the address:

| Section | What it holds | Decision |
| --- | --- | --- |
| Profile | Username, email address | existing dialogs moved |
| Security | Change password with strength advice, passkeys, authenticator with a QR code and new recovery codes, linked Google and Microsoft sign-ins read only | [scope](../../decisions/2026-12-16-sessions-password-and-connected-apps-get-screens.md), [advice](../../decisions/2026-12-16-a-new-password-box-gives-advice-only.md), [QR](decisions/2026-12-16-enrolment-shows-a-qr-code-drawn-with-uqr.md), [codes](../../decisions/2026-12-16-a-person-may-replace-their-recovery-codes.md), [linked](../../decisions/2026-12-16-linked-sign-ins-are-shown-read-only.md) |
| Sessions | This account's sessions by device, each signed out alone; accounts on this browser; sign in on another browser | [scope](../../decisions/2026-12-16-sessions-password-and-connected-apps-get-screens.md) |
| Apps | Applications the person consented to, each revoked | [scope](../../decisions/2026-12-16-sessions-password-and-connected-apps-get-screens.md) |

Theme, language and sign out stay in the avatar menu, which shrinks to those and a link to Settings.

**What a stage serves is said once.** `SignInFeatures` gains a flag for each drawn capability whose routes
differ by stage; a capability served everywhere has none
([decision](decisions/2026-12-16-a-feature-flag-for-each-capability-that-differs-by-stage.md)).

**Mail on D1.** Emailed codes, with the password reset, are served on preview stages; production's switch
ships off ([decision](../../decisions/2026-12-16-forgot-password-sends-mail-on-d1-stages.md),
[stages](../../decisions/2026-12-16-d1-mail-reaches-previews-now-and-production-on-release.md)). Each purpose
has its own subject and sentence
([decision](../../decisions/2026-12-16-each-code-mail-says-what-the-code-is-for.md)).

**The organization's screens.** An organization page where admins rename it and, on SSO stages, add a
connection and prove its domain ([decision](../../decisions/2026-12-16-an-organization-page-for-its-name-and-sso.md)).
People gets views for people, teams and roles
([decision](../../decisions/2026-12-16-people-has-views-for-people-teams-and-roles.md)), taking better-auth-ui's
team design (rename, delete with a question, permissions in words). The device and consent pages get a small
frame naming the account and organization, and a wrong device code can be typed again
([decision](../../decisions/2026-12-16-device-and-consent-pages-name-the-account-and-organization.md)). An
operator signed in as someone sees a banner with Stop on every page
([decision](../../decisions/2026-12-16-an-operators-session-shows-a-banner-with-stop.md)).

**Words** of each rewritten screen live in a catalogue with Spanish
([decision](decisions/2026-12-16-rewritten-screens-move-their-words-into-catalogues.md)); sentences fixed by
earlier decisions keep their words. Each ported file names its source, and a `NOTICE` carries better-auth-ui's
MIT notice ([decision](decisions/2026-12-16-ported-files-carry-a-notice-file-and-a-source-line.md)).

**Dialogs** are a centred box on every width
([decision](decisions/2026-12-16-a-dialog-is-a-centred-box-on-every-width.md)). The centring fault is fixed in
this exploration's pull request ([decision](decisions/2026-12-16-dialog-centring-is-fixed-now-and-phone-sheets-are-decided-in-the-brief.md)):
ui-sdk resets the popover to `inset: auto; margin: 0` and its stylesheet is not loaded, so the content takes
`inset-0 m-auto h-fit` with a height cap.

## Rabbit holes

- **Fresh sign-in and the browser's other accounts.** The prompt must refresh this account's session only;
  a sign-in that sets the browser's active account would switch the page under the person. Prove it with two
  accounts on one browser.
- **Stage differences.** Three stage classes serve three route sets
  ([report 01](research/01-our-auth-surface.md)). Each new flag is read where the existing ones are, and each
  screen is seen on a D1 stage and on a PostgreSQL stage, or written "not seen" for the one it could not reach.
- **The "We could not tell who you are" notice** after adding or switching an account is a session-reading
  fault, not wording. Diagnose it before the Sessions section is built on the same reads.
- **Opening closed routes.** New recovery codes reopen one route the server closes on purpose. Open only that
  route, behind a fresh sign-in, with a test that the authenticator-off route stays closed.
- **The operator's mark** is not in the session the browser reads. Adding it changes a contract every page
  decodes: add it as an optional field so older pages still decode.
- **Mail on D1** needs a sender and secrets on preview stages. The worker's 1Password route is read only, so a
  key that must be stored is handed to an operator, not minted here.
- **People** changed under this packet (#2049, #2062); the views start from `main` as it is when that pull
  request begins.

## No-gos

- No package of better-auth-ui is installed and no file is copied as written; only `uqr` is added, by
  [decision](decisions/2026-12-16-enrolment-shows-a-qr-code-drawn-with-uqr.md).
- No screen for API keys, OAuth clients, billing, invitations or a person's name and picture: earlier decisions
  hold them ([report 09](research/09-claims-checked.md)).
- No operators page, no unlinking a sign-in, no turning the authenticator off, no notice mails, no bottom
  sheets, no email-first sign-in, no type-to-confirm.
- No production change goes live without Benjamin's release; no new law is added.

## Map

Goal [auth-screens](../../goals/auth-screens/SPEC.md). Each part cites the code it changes, or NET-NEW.

1. **First slice, pull request 1: the driver and the sign-in card.**
   - Outcome cases beside `BetterAuthRefused` in
     [BetterAuthClient.schema.ts](../../packages/drivers/better-auth/src/BetterAuthClient.schema.ts) and
     [BetterAuthClient.service.ts](../../packages/drivers/better-auth/src/BetterAuthClient.service.ts).
   - Stage flags in [SignInFeatures.value.ts](../../packages/access/contract/src/Session/values/SignInFeatures.value.ts),
     set in [SessionIdentity.adapter.ts](../../packages/access/host/src/SessionIdentity.adapter.ts).
   - `SignIn.state.ts`, `CodeStep.state.ts` and `FreshSignIn.state.ts`: NET-NEW. They replace the loose atoms of
     [SignIn.atoms.ts](../../packages/access/web/src/SignIn/SignIn.atoms.ts) and the code steps of
     [EmailCodeFlow.component.tsx](https://github.com/beep-effect/inventory-import/blob/42adec8bc8286d01da0018d8aa8b7c080837e31d/packages/access/web/src/SignIn/EmailCodeFlow.component.tsx).
   - The card in [SignInForms.component.tsx](../../packages/access/web/src/SignIn/SignInForms.component.tsx) and
     [SignIn.screen.tsx](../../packages/access/web/src/SignIn/SignIn.screen.tsx); the second factor from
     [Authenticator.component.tsx](../../packages/access/web/src/Session/Authenticator.component.tsx) moves in.
   - The kit's [otp-input](../../packages/foundation/ui-system/ui/src/components/otp-input.tsx) in every code step;
     the badge in [LastLoginHint.component.tsx](../../packages/access/web/src/SignIn/LastLoginHint.component.tsx);
     one-colour marks in [SocialSignIn.component.tsx](../../packages/access/web/src/SignIn/SocialSignIn.component.tsx);
     a banned account's sentence in [AuthRefusal.catalog.ts](../../packages/access/contract/src/Session/AuthRefusal.catalog.ts).
   - The fresh sign-in prompt: NET-NEW, in the access web package's `Session` module.
2. **Pull request 2: the settings page.**
   - The page and its route: NET-NEW, linked from [AppSidebar.component.tsx](../../apps/inventory/src/web/Shell/AppSidebar.component.tsx)
     and listed in [Pages.data.ts](../../apps/inventory/src/web/Shell/Pages.data.ts).
   - Sections from the existing dialogs: [Passkey.component.tsx](../../packages/access/web/src/Session/Passkey.component.tsx),
     [Authenticator.component.tsx](../../packages/access/web/src/Session/Authenticator.component.tsx),
     [BrowserHandoff.component.tsx](../../packages/access/web/src/Session/BrowserHandoff.component.tsx) (with a copy
     button), and the username and email dialogs.
   - Sessions, change password, connected apps, linked sign-ins, the strength rule, the QR rule over `uqr` and new
     recovery codes: NET-NEW. The recovery-code route reopens in
     [Authenticator.config.ts](../../packages/access/host/src/Authenticator.config.ts).
   - The account-switch notice fault, read from [BrowserAccounts.atoms.ts](../../packages/access/web/src/Session/BrowserAccounts.atoms.ts).
3. **Pull request 3: mail.**
   - Email codes on D1 previews in [WorkerApp.layer.ts](../../apps/inventory/src/server/WorkerApp.layer.ts) and
     [AuthOptions.config.ts](../../packages/access/host/src/AuthOptions.config.ts), with the production switch off
     and the preview sender's settings in [Inventory.stack.ts](../../packages/infra/src/Inventory.stack.ts).
   - One mail per purpose in [SignInCodeDelivery.layer.ts](../../apps/inventory/src/server/SignInCodeDelivery.layer.ts).
4. **Pull request 4: the organization's screens.**
   - The organization page with rename and SSO setup: NET-NEW, over [Sso.config.ts](../../packages/access/host/src/Sso.config.ts).
   - People's views in [PeoplePage.screen.tsx](../../packages/access/web/src/People/PeoplePage.screen.tsx) and
     [Groups.component.tsx](../../packages/access/web/src/People/Groups.component.tsx).
   - The device and consent frame in [Device.screen.tsx](../../packages/access/web/src/Device/Device.screen.tsx) and
     [Consent.screen.tsx](../../packages/access/web/src/Consent/Consent.screen.tsx).
   - The operator's mark in [SessionState.read.ts](../../packages/access/contract/src/Session/SessionState.read.ts)
     from [Operators.config.ts](../../packages/access/host/src/Operators.config.ts), and the banner: NET-NEW.
   - Switcher initials from [Initials.value.ts](../../apps/inventory/src/web/Shell/values/Initials.value.ts).

Across all four: words into [AuthWords.data.ts](../../packages/access/web/src/Access/AuthWords.data.ts) and its
sibling catalogues with Spanish, 44 px targets on phones, and a `NOTICE` beside
[the package's licence](../../packages/access/web/LICENSE).
