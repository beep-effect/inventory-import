---
type: Research
title: better-auth-ui's Effect variant, and what of it we can reuse
description: A reading on 2026-12-16 of better-auth-ui at 11c508b (v1.7.36) for its Effect packages (effect-ui, the EffectCN views, core, locales) against our driver, refusal catalog, atoms and locale system, with the cost of a dependency, a copy and a port, and a recommendation to port.
---

# better-auth-ui's Effect variant, and what of it we can reuse

Read on 2026-12-16. Ours is the worktree `.claude/worktrees/auth-ui` at main `42adec8bc8`. Theirs is the clone of
better-auth-ui at `11c508b` (2026-12-16, v1.7.36, MIT). Nothing was installed, built or run from the clone. The npm
figures come from the public registry (`https://registry.npmjs.org/@better-auth-ui%2feffect-ui`, `...%2fcore`,
`...%2flocales`), read the same day.

Short names for the clone's folders, used in every citation below:

| Name | Folder in the clone |
| --- | --- |
| `E` | `packages/effect-ui/src` |
| `X` | `examples/effectcn-example/src/components/auth` |
| `C` | `packages/core/src` |
| `L` | `packages/locales/src` |

"Not checked" means nobody looked. The frontmatter has no `date` key: the schema for a research report is closed and
has none ([DocumentType.schema.ts](../../../packages/tooling/tool/cli/src/commands/Docs/DocumentType.schema.ts#L446-L454)),
and none of the 197 research reports in `explorations/` carries one. Tried: with `date: 2026-12-16` added,
`bun run beep docs check` fails ("gives a Research the key `date`, which the type does not declare"); without it the
check passes.

## 1. The answer in short

1. **Port, do not depend and do not copy.** Section 7 gives the cost of each.
2. The Effect variant is one day old. `packages/effect-ui` and the EffectCN example arrived in one pull request
   (`906c71e`, 2026-12-16, 1,073 files). npm has three versions of `@better-auth-ui/effect-ui`, all published on
   2026-12-16 between 07:47 and 08:13 UTC. Its own docs call it "the SDK preview"
   (`apps/docs/content/docs/effect-ui/index.mdx:38`).
3. It pins `effect` to exactly `4.2.0` as a peer (`packages/effect-ui/package.json`, `peerDependencies`). We pin
   `4.2.1` ([package.json](../../../package.json#L145)).
4. `effect/ui` does exist in our installed Effect (`node_modules/effect/package.json:70`, `"./ui"`). Every module of
   it is marked `@stability experimental` (`node_modules/effect/dist/ui/Command.d.ts:106`). A recorded decision keeps
   it out of the inventory app's screens until it is stable
   ([decision of 2026-12-09](../../builder-runtime/decisions/2026-12-09-the-description-and-react-first-and-effect-ui-when-stable.md)).
5. The views are `effect/ui` HTML builders with hand-written Tailwind class strings (`X/sign-in/view.ts:62-83`,
   `X/sign-in/styles.ts:1-34`). They are not React and do not use our kit. No view can be reused as code.
6. What is worth taking is design, in three kinds:
   - **State machines.** Each view is an Elm-style machine: a `Phase` tagged union, a `Message` tagged union, an
     `update`. They map one to one onto our `<Stem>.state.ts` law. Our auth screens have no `.state.ts` at all today
     (section 4.3).
   - **Outcome cases that are not failures.** `ChallengeRequired { methods }`, a cancelled passkey prompt,
     `OfferManualVerification`, `ReauthenticationRequired`, `PasswordCompromised`. Our driver answers `void` or one
     error for all of these (section 3.3).
   - **A handful of pure rules** from `packages/core`: password strength, the callback classifier, backup-code
     text, the QR path builder (section 5).
7. For plain refusals ours is already better for the person. Theirs flattens almost every failure to `"unconfirmed"`
   or `"unavailable"`. Ours keeps status and code and says a sentence per code
   ([AuthWords.rules.ts](../../../packages/access/web/src/Access/AuthWords.rules.ts#L89),
   [AuthWords.data.ts](../../../packages/access/web/src/Access/AuthWords.data.ts#L171-L193)).

## 2. What the Effect variant is

| Part | Where | Size | What it is |
| --- | --- | --- | --- |
| SDK | `packages/effect-ui` | 33 source files, 5,233 lines; 38 test files, 6,472 lines | `Command.Service` classes of `effect/ui` over the vanilla Better Auth client, their outcome schemas and Layers. 52 `Command.Service` declarations. No CSS, no views. |
| Views ("EffectCN") | `examples/effectcn-example/src/components/auth` | 291 files, 50,216 lines (tests left out) | Copy-in views on `effect/ui/html`, a shadcn-style registry. 96 more commands live here, not in the SDK. |
| Core | `packages/core` | 19,468 lines | Framework-free helpers, plugin option factories, TanStack Query options, English words. |
| Locales | `packages/locales` | 11 files, 3,876 lines | en-US, de-DE, es-ES, pt-BR, fr-FR. |

Counts come from `wc -l` and `grep -c 'Command.Service'` over the folders named. The clone is shallow (50 commits),
so the history before `906c71e` was not read.

What the SDK covers and what it leaves to the example (from `E/index.ts:21-325` and the list of files):

| Area | In the SDK (`E`) | Only in the example (`X`) |
| --- | --- | --- |
| Sign in with email or username and password | yes | |
| Sign up, with extra fields, with breach feedback, with an OTP continuation | yes | |
| Email OTP: sign in, verify, change address, reset password | yes | |
| Link flows: verification email, password reset link, magic link | yes | |
| Passkey sign-in, anonymous, One Tap, SIWE, phone number | yes | |
| Session status and sign-out | yes | |
| Account settings and security settings | yes, against two routes only the example serves (section 3.1) | |
| Two-factor challenge and enrollment | only `TwoFactorMethods` and plugin options (`E/two-factor.ts:21-56`) | `X/security-two-factor`, `X/security-two-factor-challenge` |
| Passkey management | | `X/security-passkeys` |
| Organizations, members, invitations, roles, teams | plugin options only (`E/organization-plugin.ts`, no `Command.Service`) | `X/organization`, 88 files, 18,210 lines |
| Admin users, API keys, device authorization, OAuth consent and clients, SSO, agent auth, billing, multi-session, delete account | | `X/admin`, `X/personal-api-keys`, `X/organization-api-keys`, `X/device-authorization`, `X/oauth-provider`, `X/sso`, `X/agent-auth`, `X/billing`, `X/multi-session`, `X/security-delete-account` |

So a dependency on the SDK would cover sign-in, sign-up, recovery and verification. It would cover none of the
organization, two-factor, passkey-management or admin work.

## 3. (a) `packages/effect-ui`, file by file

### 3.1 Inventory

"Ours" names what we have for the same job. Verdicts: **have** (ours does it), **take** (a design to port),
**n/a** (the server does not compose it), **no** (not wanted). For n/a: no file of `packages/access/host/src`
names a magic link, anonymous, phone number or SIWE plugin (one grep), and phone number is out of the plugins goal
by decision ([SPEC.md](../../../goals/better-auth-plugins/SPEC.md#L103)).

| File (lines) | What it holds | Outcome values | Ours | Verdict |
| --- | --- | --- | --- | --- |
| `outcome-schema.ts` (52) | `outcomeCase`, `withOutcomeCases`: a union whose members need `_tag` on input while the case constructors default it; adds `cases`, `guards`, `match` (`:5-52`) | | `S.TaggedUnion` gives `cases`, `guards`, `match` already ([Upload.state.ts](../../../packages/catalog/web/src/Upload/Upload.state.ts#L24)) | no |
| `auth-layer.ts` (128) | `AuthSettings`, a `Context.Service` with `layer(options)`: the client, locale, words, `emailAndPassword.strengthMeter`, plugins, extra fields, resolved by core's `resolveAuthConfig` (`:51-98`) | | The client is a module value ([BetterAuthClient.service.ts](../../../packages/drivers/better-auth/src/BetterAuthClient.service.ts#L478)); what is switched on comes with the session answer as `SignInFeatures` ([SignInFeatures.value.ts](../../../packages/access/contract/src/Session/values/SignInFeatures.value.ts)) | have |
| `index.ts` (530) | `SignInEmail`, `SignInUsername`, their Layers, `SignInFailure`, `SignInOutcome`; re-exports everything else | `Accepted`, `ChallengeRequired { methods }`, `Rejected { reason: credentials, rateLimited, unavailable }` (`:327-352`) | `signIn`, `signInUsername` answer `void` or `BetterAuthRefused` ([service](../../../packages/drivers/better-auth/src/BetterAuthClient.service.ts#L143-L148)) | take `ChallengeRequired` |
| `session.ts` (122) | `SessionStatus`, `SignOut` | `signedIn`, `anonymous`, `unavailable` (`:5-9`); `signedOut`, `unconfirmed` (`:11`) | The session atom reads our own Identity API ([Session.atoms.ts](../../../packages/access/web/src/Session/Session.atoms.ts#L124)); `signOut` is `void` or refused ([service](../../../packages/drivers/better-auth/src/BetterAuthClient.service.ts#L365)) | take the rule "signed out only when a fresh read says so" (`:104-121`); how ours confirms a sign-out was not checked |
| `captcha.ts` (47) | `withCaptcha`: takes a one-use token, sets `x-captcha-response`, always resets the widget (`:13-47`) | | `ChallengeResponse` reference and `challengeOptions`, same header ([service](../../../packages/drivers/better-auth/src/BetterAuthClient.service.ts#L46-L55), [schema](../../../packages/drivers/better-auth/src/BetterAuthClient.schema.ts#L30)) | have |
| `auth-view-paths.ts` (27) | `baseAuthViewPaths` (sign-in, sign-up, sign-out, redirect, verify-email, verify-email-link, password-recovery-otp, two-factor); `resolveAcceptInvitationSegment`, which throws (`:3-27`) | | No auth routes. A view is an atom (`signInView`, `shownForm` in [SignIn.atoms.ts](../../../packages/access/web/src/SignIn/SignIn.atoms.ts#L53-L60)) or a query flag (`/?verify=authenticator`) | take the names only if the plan gives auth views addresses |
| `two-factor.ts` (56) | Plugin options; `TwoFactorMethods = Array(totp, otp)` (`:56`); `hasTwoFactorPlugin` | | `SignInFeatures.authenticator` | take `TwoFactorMethods` as a `LiteralKit` |
| `username-plugin.ts` (41) | Resolved options: `minUsernameLength`, `maxUsernameLength`, `usernamePrefix`, `isUsernameAvailable`, `displayUsername` (`:12-19`) | | [Username.value.ts](../../../packages/access/contract/src/Session/values/Username.value.ts) (its rules not compared) | have |
| `passkey.ts` (127) | `SignInPasskey { autoFill }` | `SignedIn`, `Cancelled`, `Unavailable` (`:40-44`); cancel is read from codes `AUTH_CANCELLED`, `ERROR_CEREMONY_ABORTED`, `ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY` (`:78-86`) | `memberPasskeys.signIn` ([service](../../../packages/drivers/better-auth/src/BetterAuthClient.service.ts#L458)): a cancel is a `BetterAuthRefused` like any other | take `Cancelled` |
| `one-tap.ts` (131) | `promptOneTap`: stops on abort, delivers one error, hands a two-factor redirect to `onTwoFactor` (`:66-131`) | | `promptOneTap` ignores every failure ([service](../../../packages/drivers/better-auth/src/BetterAuthClient.service.ts#L435-L449)) | have; the two-factor branch after One Tap was not checked in ours |
| `email-otp-plugin.ts` (50) | Resolved options: `otpLength`, `signIn`, `emailVerification`, `passwordReset`, `changeEmail`, `verifyCurrentEmail`, `disableSignUp` (`:15-27`) | | `SignInFeatures.emailCode` | have |
| `email-otp-entry.ts` (218) | `RequestEntryEmailOtp { email, purpose }`, `SignInEmailOtp`, `VerifySignUpEmailOtp` | `acknowledged`/`unconfirmed`; `signedIn`/`unconfirmed`; `verified`/`unconfirmed` (`:13-24`). "Acknowledgement is intentionally independent of account existence or delivery" (`:110`) | `requestCode`, `redeemCode`, `requestVerification`, `verifyEmail` ([service](../../../packages/drivers/better-auth/src/BetterAuthClient.service.ts#L156-L169)); our words already say "If this address can be verified" ([AuthWords.data.ts](../../../packages/access/web/src/Access/AuthWords.data.ts)) | have |
| `verify-email-otp.ts` (178) | `SendVerificationOtp`, `VerifyEmailOtp { code }` for the signed-in person | `acknowledged`/`unconfirmed`; `verified`/`unconfirmed` (`:4-12`) | as above | have |
| `email-otp-change-address.ts` (181) | `RequestCurrentAddressOtp`, `RequestNewAddressOtp { newEmail, currentCode }`, `ConfirmNewAddressOtp { newEmail, newCode }` | `acknowledged`/`unconfirmed`; `changed`/`unconfirmed` (`:5-12`) | `askCurrentCode`, `askEmailChange`, `confirmEmailChange` ([ChangeEmail.atoms.ts](https://github.com/beep-effect/inventory-import/blob/3a732f3c417933153fbfa8bea461c8c0539a08fa/packages/access/web/src/Session/ChangeEmail.atoms.ts#L48-L82)) | have |
| `request-password-reset-otp.ts` (81) | `RequestPasswordResetOtp { email }` | `acknowledged`, `unconfirmed` (`:5-8`) | `requestPasswordReset` | have |
| `reset-password-otp.ts` (138) | `ResetPasswordOtp`, `ResetPasswordOtpDetailed { email, code, password }` | `reset`, `unconfirmed`, and `passwordCompromised` in the detailed one (`:6-11`) | `resetPassword`; `PASSWORD_COMPROMISED` has its sentence ([AuthWords.data.ts](../../../packages/access/web/src/Access/AuthWords.data.ts#L179)) | have |
| `sign-up-email.ts` (394) | Four commands: `SignUpEmail`, `SignUpEmailDetailed` (with username), `SignUpWithEmail`, `SignUpWithEmailDetailed` (`:58-113`) | `Accepted`, `Rejected`, `Unconfirmed`, and `PasswordCompromised` in the detailed ones (`:17-43`) | `signUp` ([service](../../../packages/drivers/better-auth/src/BetterAuthClient.service.ts#L191)) | have; `Unconfirmed` (made, but the session could not be confirmed) is a case ours does not tell apart |
| `sign-up-fields.ts` (160) | Admission of configured extra sign-up fields | | No extra fields on our form ([BetterAuthClient.schema.ts](../../../packages/drivers/better-auth/src/BetterAuthClient.schema.ts#L86)) | no |
| `signup-email-otp-continuation.ts` (129) | Sign-up that may end by offering a code | `SignUpOutcome` plus `OfferManualVerification` (`:18-22`) | Verify-address dialog ([VerifyAddress.atoms.ts](../../../packages/access/web/src/SignIn/VerifyAddress.atoms.ts)) is opened by hand | take the case |
| `account-settings.ts` (244) | `ReadAccountSettings`, `UpdateAccountProfile`, `RequestAccountEmailChange`, `ConfirmAccountEmailChange`, `SwitchAccountSession`, `RemoveAccountSession` (`:60-99`); `AccountImage` as a bounded data URL (`:4-11`) | `Loaded`, `SignedOut`, `Unavailable` (`:47-51`); `confirmed`, `unconfirmed` (`:54-57`) | [BrowserAccounts.atoms.ts](../../../packages/access/web/src/Session/BrowserAccounts.atoms.ts), [Username.atoms.ts](../../../packages/access/web/src/Session/Username.atoms.ts), [ChangeEmail.atoms.ts](https://github.com/beep-effect/inventory-import/blob/3a732f3c417933153fbfa8bea461c8c0539a08fa/packages/access/web/src/Session/ChangeEmail.atoms.ts) | It calls `/api/auth/account-settings` (`:101`), a route served only by the example (`examples/effectcn-example/server/fixture-account-settings.ts:3`). Take the read's sanity rules (`:171-186`: exactly one active session, unique ids) |
| `security-settings.ts` (393) | `ReadSecuritySettings`, `ChangeSecurityPassword`, `RevokeSecuritySession`, `RevokeOtherSecuritySessions`, `LinkSecurityAccount`, `UnlinkSecurityAccount`, the detailed reads and `MutateSecuritySettings` (`:29-131`) | Reads: `Loaded`, `Unavailable`, `ReauthenticationRequired` (`:80-92`). Mutation: `confirmed`, `unconfirmed`, `reauthentication-required`, `compromised`, `unavailable` (`:94-100`). Operations: `Password`, `Revoke`, `RevokeOthers`, `RevokeAll`, `Recovery { link, otp }`, `Link`, `Unlink` (`:102-113`) | No screen for active sessions, linked accounts or change password was found in [packages/access/web/src](../../../packages/access/web/src) or `apps/inventory/src/web` (by file name and one grep; not checked further) | It calls `/api/auth/security-settings` (`:133`), served only by the example (`examples/effectcn-example/server/security-settings.ts`). Take the operation union and `ReauthenticationRequired` |
| `organization-plugin.ts` (395) | Plugin options: view paths, logo upload, dynamic access control, billing code, role labels. No command | | [People.atoms.ts](../../../packages/access/web/src/People/People.atoms.ts), [Groups.atoms.ts](../../../packages/access/web/src/People/Groups.atoms.ts) | no |
| `theme-plugin.ts` (17) | `ThemeModeValue = system, light, dark` | | Our own theme | no |
| `send-verification-email.ts` (101) | Verification by link | `acknowledged`, `unconfirmed` (`:4-7`) | We verify by code | n/a |
| `request-password-reset.ts` (114), `reset-password.ts` (143) | Reset by link and token | `acknowledged`/`unconfirmed`; `reset`/`unconfirmed`/`passwordCompromised` | We reset by code | n/a |
| `magic-link.ts` (122) | `RequestMagicLink`; callback paths made same-origin twice, once decoded (`:73-84`) | `Acknowledged`, `Unavailable` (`:49-52`) | | n/a |
| `anonymous.ts` (77) | `SignInAnonymous` | `Confirmed`, `Unavailable` (`:30-33`) | | n/a |
| `phone-number-plugin.ts` (81), `phone-number.ts` (176), `phone-number-password.ts` (211), `phone-number-account.ts` (234) | Phone OTP, phone and password, phone on the account | | | n/a |
| `siwe.ts` (135) | Sign in with Ethereum | `Cancelled` on wallet code 4001 (`:131-133`) | | n/a |

### 3.2 `AuthSettings`, the Layers, redaction

- **Layers.** Each command is a `Command.Service` class with a static `layer` that reads `AuthSettings` and builds the
  implementation (`E/index.ts:373-389`). A caller merges the layers it wants and provides `AuthSettings.layer({
  authClient })` once (`packages/effect-ui/skills/better-auth-ui-effect-ui/SKILL.md`). Ours is one record of
  functions, `BetterAuthClient`, made by `makeBetterAuthClient(load)` over a lazily imported client, with a test
  double passed the same way ([service](../../../packages/drivers/better-auth/src/BetterAuthClient.service.ts#L221-L223)).
  The screen-side copy adds the Turnstile token and turns a failed chunk load into `ChunkNotLoaded`
  ([Auth.browser.ts](../../../packages/access/web/src/Access/Auth.browser.ts#L51)). One Layer per command would be more
  files for the same thing here.
- **A command needs the framework.** `Command.Service.Implementation` is `(args) => Effect<A, Err, FrameworkService>`
  (`node_modules/effect/dist/ui/Command.d.ts:688-697`). Running one from an atom means providing `effect/ui`'s
  framework services. Not tried.
- **Redaction.** Every secret argument is `Schema.Redacted(Schema.String)`: email, password, code, token, callback
  URL (`E/index.ts:377-378`, `E/magic-link.ts:54-63`, `E/reset-password.ts:12-15`). Outcomes never carry a user, a
  token, a cookie or the server's error body (`apps/docs/content/docs/effect-ui/index.mdx:22`). Ours redacts the same
  inputs with `S.RedactedFromValue` ([schema](../../../packages/drivers/better-auth/src/BetterAuthClient.schema.ts#L49))
  and takes `Redacted` arguments throughout the driver. Ours keeps Better Auth's `message` on the error as
  `sentence`, described as "the provider's text, not the app's words"
  ([schema](../../../packages/drivers/better-auth/src/BetterAuthClient.schema.ts#L156)). The catalog says a screen never
  shows it ([AuthRefusal.catalog.ts](../../../packages/access/contract/src/Session/AuthRefusal.catalog.ts#L13-L22)).
- **Request hardening.** Theirs sets `retry: 0`, `redirect: "error"`, `cache: "no-store"`, `credentials` and `mode`
  `"same-origin"` on each call, and refuses an answer that carries a redirect (`E/passkey.ts:92-100`,
  `E/sign-up-email.ts:117-137`). Whether our browser client sets any of these was not checked
  ([browserClient.ts](../../../packages/drivers/better-auth/src/internal/browserClient.ts)).

### 3.3 Error mapping, theirs against ours

| | Theirs | Ours |
| --- | --- | --- |
| Shape | The error channel is `never`. A failure is a success value in the outcome union (`E/index.ts:455`, `Effect.orElseSucceed(rejectSignIn)`) | A typed error, `BetterAuthRefused { status, code, sentence }` ([schema](../../../packages/drivers/better-auth/src/BetterAuthClient.schema.ts#L156-L179)), decoded from the client's answer by `ClientAnswer` ([schema](../../../packages/drivers/better-auth/src/BetterAuthClient.schema.ts#L250)) in `asked` ([service](../../../packages/drivers/better-auth/src/BetterAuthClient.service.ts#L109-L113)) |
| Sign-in failure | Three reasons: `credentials` (code `INVALID_EMAIL_OR_PASSWORD`), `rateLimited` (status 429), `unavailable` (everything else) (`E/index.ts:436-454`). Username adds status 422 and `INVALID_USERNAME_OR_PASSWORD` (`:518-524`) | 429 first, then a sentence by code, then by status and by which step was asked ([AuthWords.rules.ts](../../../packages/access/web/src/Access/AuthWords.rules.ts#L37-L67)); 19 codes have their own sentence ([AuthWords.data.ts](../../../packages/access/web/src/Access/AuthWords.data.ts#L171-L193)) |
| Everything else | One word: `unconfirmed` or `Unavailable`. A wrong code and an expired code are the same outcome (`E/email-otp-entry.ts:17-24`) | `INVALID_OTP`, `OTP_EXPIRED`, `TOO_MANY_ATTEMPTS` each say what to do ([AuthWords.data.ts](../../../packages/access/web/src/Access/AuthWords.data.ts#L180-L182)) |
| Known codes | Read ad hoc with `getAuthErrorCode` (`C/lib/auth-error-message.ts:21-26`) | 115 codes as a `LiteralKit` ([AuthRefusalCode.value.ts](../../../packages/access/contract/src/Session/values/AuthRefusalCode.value.ts#L24)), each with English and Spanish ([AuthRefusal.catalog.ts](../../../packages/access/contract/src/Session/AuthRefusal.catalog.ts#L24)) |
| Two-factor needed | A success case: `ChallengeRequired { methods }` from `isTwoFactorRedirect` (`E/index.ts:417-421`) | Not an outcome. The client plugin navigates to `/?verify=authenticator` ([browserClient.ts](../../../packages/drivers/better-auth/src/internal/browserClient.ts#L47)), then `secondFactor` posts the code and replaces the location ([Authenticator.atoms.ts](../../../packages/access/web/src/Session/Authenticator.atoms.ts#L260)) |
| Confirming success | After sign-in it reads the session again with the cookie cache off and accepts only when the user ids match (`E/index.ts:423-434`); the same after passkey, sign-up, sign-out | Not checked how ours confirms |
| Re-authentication | `ReauthenticationRequired` as a read outcome and a mutation outcome (`E/security-settings.ts:74-100`); codes `SESSION_NOT_FRESH`, `SESSION_EXPIRED` (`C/lib/auth-query-retry.ts:18-21`) | `SESSION_NOT_FRESH` is in our codes ([AuthRefusalCode.value.ts](../../../packages/access/contract/src/Session/values/AuthRefusalCode.value.ts#L58)); no flow branches on it (not checked beyond a grep) |

Reading: theirs is strict about what leaks and coarse about what it tells the person. Ours tells the person more.
Replacing our error with their outcome unions would lose the per-code sentences. The cases to add are the ones that
are not refusals: the flow continues another way.

### 3.4 Against `packages/access/web/src/**/*.atoms.ts`

Our 22 atoms files hold a flow as several loose atoms, not as one state value. Reset password is the clearest:
`resetDestination` (an `Option` of the address), `resetDone` (a boolean), `askReset` and `confirmReset`, each
setting the other two by hand ([ResetPassword.atoms.ts](https://github.com/beep-effect/inventory-import/blob/42adec8bc8286d01da0018d8aa8b7c080837e31d/packages/access/web/src/SignIn/ResetPassword.atoms.ts#L19-L63)).
Their machine for the same flow is one `Phase`: `Request`, `Requesting`, `Reset`, `Resetting`, `Complete`
(`X/password-recovery-otp.ts:111`). Waiting and failure come from each `Atom.fn`'s `AsyncResult`, read through
`matchAttempt` ([Attempt.rules.ts](../../../packages/access/web/src/Session/Attempt.rules.ts#L17)). So "which step am
I on" is spread across an `Option`, a boolean and two results. This is the gap the machines fill.

### 3.5 Effect version, and `effect/ui`

| Fact | Evidence |
| --- | --- |
| Peer is exactly `effect@4.2.0`, plus `@better-auth-ui/core@^1.7.35` | `packages/effect-ui/package.json`, `peerDependencies`; the npm record says the same |
| We install `effect@4.2.1` from the catalog, with `@effect/atom-react@4.2.1` | [package.json](../../../package.json#L116), [package.json](../../../package.json#L145) |
| `effect/ui` is in our install | `node_modules/effect/package.json:70-84` exports `./ui`, `./ui/html`, `./ui/kit`, `./ui/testing` |
| `Command.Service` exists there, since 4.2.0, experimental | `node_modules/effect/dist/ui/Command.d.ts:653-679` |
| We use `effect/ui` in two apps only | `apps/docs` and `apps/taxonomy` (grep for `from "effect/ui`); [docs/ui.md](../../../docs/ui.md#L24) |
| Its modules "may break in patch releases"; the inventory screens stay React on atoms until it is stable | [decision of 2026-12-09](../../builder-runtime/decisions/2026-12-09-the-description-and-react-first-and-effect-ui-when-stable.md) |
| An earlier library's EffectUI client was declined for the same reason | [decision of 2026-12-03](../../alchemy-domain/decisions/2026-12-03-effect-ui-is-not-used.md) |

Whether `bun install` only warns or fails on the 4.2.0 against 4.2.1 peer was not tried. An exact peer on an
experimental module is deliberate: a patch release may break it.

## 4. (b) How the EffectCN views model state

### 4.1 The four files of a view

Sign-in is the reference (`X/sign-in/`):

| File | Holds | Evidence |
| --- | --- | --- |
| `definition.ts` | `SignInMessage` (15 cases), `SignInProps`, `SignInEvent` (what the parent hears), `Phase` (`Editing { promptError, maybeEmailError, maybePasswordError, maybeError }`, `Pending`, `Accepted`, `Continuing`), the model (`phase`, `guest`, `visible`, `remembered`), `Html.component({ props, model, message, events })`, and the field checks | `:21-42`, `:44-55`, `:57-62`, `:90-100`, `:112-117`, `:127-137`, `:141-157` |
| `init.ts` | The starting model | `:3-7` |
| `commands.ts` | Turns an SDK outcome into a message (`signInCompletion`), chooses email or username by `@`, and one DOM command (focus the password box) | `:26-39`, `:46-57`, `:59-60` |
| `update.ts` | `(context, message) => model or step`. `$.evolve(...)` changes the model, `.run(command)` starts work, `.emit(event)` tells the parent. A message that arrives in the wrong phase returns the model unchanged | `:27-45`, `:82-116`, `:147-170` |
| `view.ts` | `SignInDefinition.view((h, model) => ...)`, an HTML builder with class strings | `:62-83` |
| `runtime.ts` (admin only) | Table, page and inspector schemas and the loaders for the admin users screen | `X/admin/runtime.ts:17-90` |

Larger views split further (`shared-definition.ts`, `shared-update.ts`, `profile-update.ts`, `email-update.ts` in
`X/settings`). Small ones keep everything in one file (`X/reset-password.ts`, `X/forgot-password.ts`).

Two views are not machines. The two-factor challenge and the two-factor dialog mount an imperative DOM card and
report events from callbacks (`X/security-two-factor-challenge/two-factor-challenge.ts:22-106`,
`X/security-two-factor/dialog.ts:104`, a mutable `clearPhase`). Only their event and result names are worth reading.

### 4.2 How it maps onto our `<Stem>.state.ts`

Our law: a web `.state.ts` is one machine that exports `State`, `Message`, `Intent`, `initial` and `update`, read
whole as `<Stem>State` ([docs/ui.md](../../../docs/ui.md#L107-L115)). `update` returns the next state and its intents;
the atoms run the intents ([Upload.state.ts](../../../packages/catalog/web/src/Upload/Upload.state.ts#L634)).

| Theirs | Ours | Change on the way |
| --- | --- | --- |
| model struct with a `Phase` enum inside | `State`, an `S.TaggedUnion` | Fold the loose model fields into the cases that need them |
| `Message`, a `UiSchema.TaggedEnum` | `Message`, an `S.TaggedUnion` | Tags are already PascalCase |
| `.run(command)` and `.emit(event)` | `Intent`, an `S.TaggedUnion` | Each command and each parent event becomes an intent case; the atoms file runs it against the driver |
| `init.ts` | `initial` | |
| `update($, message)` with phase guards | `update`, a `dual` returning `{ state, intents }` | No context object; return the pair |
| `commands.ts` | the `.atoms.ts` file | Outcome to message happens where the atom runs the intent |
| `view.ts` | `.screen.tsx` and `.component.tsx` on `@inventory/ui` | Rewritten; nothing carries over |
| field checks in `definition.ts` | `.form.ts` and `.rules.ts` on schemas | We already have [SignIn.form.ts](../../../packages/access/web/src/SignIn/SignIn.form.ts) |

Things to change while porting, each a law of ours:

- Lower-case literal phases become PascalCase cases. `X/email-otp/email-otp-entry-definition.ts:41-48` has
  `"entry"`, `"sending"`, `"challenge"`, `"resending"`, `"verifying"`, `"confirmed"`; SF-12 refuses them
  ([docs/laws.md](../../../docs/laws.md#L178-L184)).
- An error held as a string in the model (`error: Schema.String`, same file `:52`) becomes a case with its facts, so
  the words come from a catalog ([docs/standards/locale.md](../../../docs/standards/locale.md)).
- `Option` in place of `Schema.optional` flags; every key annotated (SF-1, SF-4 in
  [schema-first.md](../../../docs/standards/schema-first.md)).

### 4.3 Machines worth copying

Our access web package has no `.state.ts` today: `find packages/access/web/src -name '*.state.ts'` prints nothing,
while catalog web has two. "States" lists the phase union with its line. "Messages" is the count of cases with the
line of the union. A row marked **first** is a flow we already have on screen and whose state is loose atoms today.

| Their view | States | Messages | Events to the parent | Our files today | Worth copying |
| --- | --- | --- | --- | --- | --- |
| `sign-in/definition.ts` | `Phase`: Editing, Pending, Accepted, Continuing `:90` | 15 `:21` | SignedIn; ChallengeRequired | [SignIn.atoms.ts](../../../packages/access/web/src/SignIn/SignIn.atoms.ts), [SignIn.form.ts](../../../packages/access/web/src/SignIn/SignIn.form.ts) | **first**. `Continuing` (a second factor is next) is the case we lack |
| `sign-up/definition.ts` | `Phase`: Editing, Pending, Accepted `:178` | `Settled` per variant `:64-114` | SignedIn, Accepted, GuestSignedIn, ManualVerificationOffered, AttemptStarted, Unconfirmed `:94-130` | same files (`ShownForm`) | **first**, with `ManualVerificationOffered` |
| `email-otp/email-otp-entry-definition.ts` | entry, sending, challenge, resending, verifying, confirmed, with a resend `cooldown` `:40-53` | 10 `:11` | SignedIn | [EmailCodeSignIn.atoms.ts](https://github.com/beep-effect/inventory-import/blob/42adec8bc8286d01da0018d8aa8b7c080837e31d/packages/access/web/src/SignIn/EmailCodeSignIn.atoms.ts), [EmailCodeFlow.rules.ts](https://github.com/beep-effect/inventory-import/blob/42adec8bc8286d01da0018d8aa8b7c080837e31d/packages/access/web/src/SignIn/EmailCodeFlow.rules.ts) | **first**. The resend cooldown tick is new to us (not checked whether ours has one) |
| `password-recovery-otp.ts` | `Phase`: Request, Requesting, Reset, Resetting, Complete `:111` | 5 `:39` | PasswordReset | [ResetPassword.atoms.ts](https://github.com/beep-effect/inventory-import/blob/42adec8bc8286d01da0018d8aa8b7c080837e31d/packages/access/web/src/SignIn/ResetPassword.atoms.ts) | **first** |
| `email-otp/forgot-password-otp.ts`, `reset-password-otp.ts`, `set-password-otp.ts` | Editing, Pending, Acknowledged `:29` | 2, 4, 4 | RequestAcknowledged, PasswordReset, PasswordEstablished | same | Covered by the row above; `set-password-otp` (a social-only account sets its first password) is a flow we lack |
| `verify-email-otp.ts`, `email-otp/verify-email-otp-definition.ts` | `Phase`: Ready, Requesting, Verifying, Verified `:50` | 4 `:27`; 9 `:11` | Verified, RequestAcknowledged, ChangedEmail | [VerifyAddress.atoms.ts](../../../packages/access/web/src/SignIn/VerifyAddress.atoms.ts) | **first** |
| `verify-email.ts` | `ResendPhase`: Ready, Sending, Unconfirmed `:66` | 4 `:28` | | same | The cooldown and "open your inbox" tip only |
| `email-otp/change-email-otp-definition.ts` | `Phase`: Loading, Unavailable, Editing, Sending, Challenge, CheckingCurrent, Confirming `:12` | 8 `:21` | AccountChanged | [ChangeEmail.atoms.ts](https://github.com/beep-effect/inventory-import/blob/3a732f3c417933153fbfa8bea461c8c0539a08fa/packages/access/web/src/Session/ChangeEmail.atoms.ts) (four atoms and three functions) | **first** |
| `security-two-factor-challenge/two-factor-challenge.ts` | none; events only | | Ended { abandoned }, Confirmed `:17` | [Authenticator.atoms.ts](../../../packages/access/web/src/Session/Authenticator.atoms.ts#L246-L260) | Write our own machine; take the method list `totp`, `otp`, `backup-code` (`:11`) and the verify results `invalid`, `unconfirmed`, `verified` (`:60-97`) |
| `security-two-factor/two-factor-settings.ts` | `Phase`: Loading, Ready, Unavailable, Managing `:20` | 4 `:26` | | [Authenticator.atoms.ts](../../../packages/access/web/src/Session/Authenticator.atoms.ts#L202-L238) | **first**; the enrollment steps are in their imperative dialog, so design ours |
| `security-passkeys/configured-card.ts`, `client.ts` | `Dialog`: Closed, Add, Rename, Delete, Reauthenticate `:23`; `List`: Loading, Loaded, Failed, SignedOut `client.ts:19` | 12 `:30` | | [Passkey.atoms.ts](../../../packages/access/web/src/Session/Passkey.atoms.ts) | **first** |
| `passkey/button-runtime.ts` | | 3 `:16`: CheckedMediation, PressedPasskey, SettledPasskey | SignedIn | `signInWithPasskey` in [Passkey.atoms.ts](../../../packages/access/web/src/Session/Passkey.atoms.ts#L45) | Small; take conditional mediation (autofill) as a rule |
| `multi-session/switch-account-submenu.ts`, `manage-accounts.ts` | `Phase`: Closed, Loading, Ready, Switching, Unavailable, Failed `:23` | 8 `:31`; 3 | | [BrowserAccounts.atoms.ts](../../../packages/access/web/src/Session/BrowserAccounts.atoms.ts) | **first** |
| `sso/email-first-sign-in.ts` | `Phase`: Entry, Pending, Fallback, Redirecting `:21` | 5 `:28` | | [WorkAccountSignIn.atoms.ts](../../../packages/access/web/src/SignIn/WorkAccountSignIn.atoms.ts) | **first**. `Fallback` (no provider for this address, offer the password) is a case to check against ours |
| `device-authorization/device-authorization.ts` | `Phase`: Entry, Verifying, Review, Deciding, Finished `:22`; result `Verification`: SignIn, Invalid, Reviewed, Finished `commands.ts:13` | 6 `:29` | RequestedSignIn, RequestedReturn | [Device.atoms.ts](../../../packages/access/web/src/Device/Device.atoms.ts) (eight exports) | **first** |
| `oauth-provider/consent/` (`card.ts`, `contract.ts`, `views.ts`) | no tagged phase found | | | [Consent.atoms.ts](../../../packages/access/web/src/Consent/Consent.atoms.ts) | Not read in detail |
| `organization/create-organization-dialog.ts`, `organization-slug-check.ts` | `Phase`: Closed, Editing, Submitting, Denied `:45`; `SlugCheck`: Idle, Checking, Checked `:50` | 9 `:55` | OrganizationCreated, DialogDismissed | `createOrganization` in [SignIn.atoms.ts](../../../packages/access/web/src/SignIn/SignIn.atoms.ts#L112) | **first**; the live slug check is new |
| `organization/organization-switcher.ts` | `Load`: Loading, Provided, Loaded, Unavailable `:31`; `Selection`: Idle, Switching, Rejected `:37` | 11 `:42` | NavigateToOrganization, ActiveOrganizationChanged, OrganizationCreated, SwitchPendingChanged | `switchOrganization`, `switching` in [Session.atoms.ts](../../../packages/access/web/src/Session/Session.atoms.ts#L100) | Yes |
| `organization/accept-invitation.ts`, `user-invitations.ts` | `Phase`: Loading, SignedOut, VerificationRequired, NotAvailable, ReadFailed, Ready, Pending, Resolved `:20` | 4 `:37` | Accepted, Rejected, Returned | none found by file name | Yes, if invitations by link are in scope |
| `organization/invite-member-dialog.ts` | `Phase`: Closed, Opened, Created `:45`; `Open`: Editing, Submitting `:36`; `RoleDraft`: FixedMember, Unselected, Selected, Multiple `:30` | 10 `:50` | InvitationCreated | [AddPerson.atoms.ts](../../../packages/access/web/src/People/AddPerson.atoms.ts) | Yes |
| `organization/edit-member-roles-dialog.ts`, `remove-member-dialog.ts`, `bulk-remove-members.ts` | `Phase`: Checking, Hidden, Ready, Opening, Rejected, Editing, Saving, Rechecking `:41`; Checking, Hidden, Ready, Opening, Confirming, Removing, Blocked, Finished `:40`; Selecting, Confirming, Pending `:20` | 7 `:51`; 6 `:50` | UpdatedMemberRole; RemovedMember | [People.atoms.ts](../../../packages/access/web/src/People/People.atoms.ts), [PeopleCells.atoms.ts](../../../packages/access/web/src/People/PeopleCells.atoms.ts) | Yes. `LastOwner` and `Blocked` are results to keep (`member-role-commands.ts:34`) |
| `organization/organization-roles.ts`, `dynamic-role-create-dialog.ts`, `-edit-dialog.ts`, `-delete-dialog.ts` | `Phase`: Suspended, Loading, Ready, Denied, Unavailable `:28`; Closed, Editing, Pending, Unconfirmed `:39`; Loading, Denied, Unavailable, ReadOnly, Editing, Pending `:34`; Confirming, Pending, Blocked `:19` | 13, 9, 7, 3 | Reconcile, Saved, Deleted | [Groups.atoms.ts](../../../packages/access/web/src/People/Groups.atoms.ts) (seventeen exports) | Yes. Results `NameTaken`, `LimitReached`, `InUse` (`dynamic-role-create-commands.ts:32`, `dynamic-role-delete-commands.ts:37`) |
| `organization/organization-teams.ts`, `team-create-dialog.ts`, `team-rename-dialog.ts`, `team-removal-dialog.ts`, `team-member-add-dialog.ts`, `team-roster-dialog.ts`, `team-switcher.ts` | `Phase`: Suspended, Loading, Ready, Denied, Unavailable `:19`; Closed, Editing, Pending, Unconfirmed `:21`; Editing, Pending, Unconfirmed `:16`; Confirming, Pending, Blocked `:14`; `Page`/`Action` `:17-23`; Closed, Loading, Ready, Denied, Unavailable, RemovalDenied `:17`; Loading, Ready, Failed `:29` | 12, 6, 4, 3, 8, 9, 5 | Reconcile, Closed, RequestedCatalogue, SelectionChanged | [Groups.atoms.ts](../../../packages/access/web/src/People/Groups.atoms.ts) | Yes. Results `ActiveTeam`, `LastTeam` (`team-removal-commands.ts:10`) |
| `organization/organization-invitations.ts`, `cancel-invitation.ts`, `bulk-cancel-invitations.ts`, `people-table-resend.ts` | `Phase`: Ready, Pending, Failed, Confirmed `:41`; Selecting, Confirming, Pending `:32`; `TableResend`: Idle, Pending, Failed, Renewed `:9` | 4 `:47` | CanceledInvitation | none found by file name | If pending invitations are shown |
| `organization/people-roster.ts`, `people-state.ts`, `organization-people.ts`, `organization-members.ts` | `PeopleState`: Loading, Ready, Failed `:43`; `MemberPagePhase` `:57` | 34 `:343` | Completed, InvitationCreated, ObservedPagedPeople | [PeopleTable.atoms.ts](../../../packages/access/web/src/People/PeopleTable.atoms.ts) | No. Ours is the data-table kit; a 34-message roster machine is their table |
| `organization/profile-definition.ts`, `organization-danger-zone.ts`, `organizations.ts` | `Phase`: Loading, Unavailable, Ready `:39`; `Notice`: Quiet, Saved, InvalidFields, SlugTaken, Failed `:48`; Loading, ReadFailed, Ready, Confirming, Pending, Completed `:34` | 15 `:55`; 7 `:42`; 3 | ProfileChanged, OrganizationCreated | none found by file name | Only if organization settings are in scope |
| `settings/shared-definition.ts` (account settings) | `Account`: Loading, Available, Unavailable, SignedOut `:87`; `Email`: Editing, Requesting, Verifying, Confirming `:94`; `Pending`: Idle, PreparingAvatar, Mutating, Refreshing `:112`; `Notice`: Quiet, Failed, Success `:119` | 18 `:139` | ThemeChanged, AccountChanged, SignedOut | [Username.atoms.ts](../../../packages/access/web/src/Session/Username.atoms.ts), [ChangeEmail.atoms.ts](https://github.com/beep-effect/inventory-import/blob/3a732f3c417933153fbfa8bea461c8c0539a08fa/packages/access/web/src/Session/ChangeEmail.atoms.ts), [Language.atoms.ts](../../../packages/access/web/src/Session/Language.atoms.ts) | If the plan makes one account page |
| `settings/security/active-sessions.ts` | `Operation`: Ready, Confirming, Revoking, RevokingBulk, RefreshingOthers, SignedOut `:41` | 7 `:50` | SignedOut | none found | Yes, if the screen is in scope |
| `settings/security/change-password.ts` | `Account`: Loading, Credential, Social, Unavailable, ReauthenticationRequired `:44`; `Operation`: Ready, Changing, RequestingReset, LinkSent, CodeSent `:52` | 10 `:60` | PasswordChanged, PasswordResetCodeSent | none found | Yes, if the screen is in scope. `Social` (no password yet) is the case easy to forget |
| `settings/security/linked-accounts.ts` | `IdentityList`: Loading, Loaded, Unavailable, ReauthenticationRequired `:39`; `Operation`: Ready, Linking, Redirecting, Unlinking, Reauthentication `:46` | 7 `:54` | | none found | Yes, if the screen is in scope |
| `security-delete-account/delete-account.ts` | `Phase`: Loading, Unavailable, Ready, Confirming, Deleting, ReauthenticationRequired, SignedOut, VerificationSent, Deleted `:55` | 6 `:66` | AccountDeleted, ReauthenticationRequested | none found | Product question first |
| `personal-api-keys/definition.ts`, `organization-api-keys/` | `PageRead`: Loading, Loaded, Failed, SignedOut `:6`; `Operation`: Ready, Creating, Issuing, Editing, Renaming, ConfirmingDeletion, Deleting `:12` | 13 `:37` | | none found | If an API key screen is in scope. `Issuing` (the key is shown once) is the case to keep |
| `admin/definition.ts`, `admin/runtime.ts` | `Page`: Loading, Denied, Failed, Ready `runtime.ts:45`; `Inspector`: Closed, Loading, Denied, Failed, Ready `:82` | 23 `:8` | | none found | If an operators screen is in scope |
| `agent-auth/grants/definition.ts` | `Phase`: Loading, ListFailed, Ready, Confirming, Revoking `:39` | 9 `:47` | | none found | If in scope |
| `oauth-provider/management/oauth-clients.ts`, `authorized-applications.ts` | Loading, Ready, Failed `:36`, `:44` | 5, 4 | | none found | If in scope |
| `sso/organization-sso-providers.ts`, `sso/providers.ts` | `Phase`: Pending, Failed, Ready `:17`; `ProviderAction`: List, Register, Update, Delete, Request, Verify `:18` | 2 | | none found | If in scope |
| `billing/billing-settings.ts` | `Mode`: Idle, Confirming, Submitting, Failed `:15`; `Phase`: Loading, Unavailable, Ready `:21`; `Action`: Checkout, Portal, Cancel, Restore, Seats `commands.ts:14` | 7 `:26` | | none found | If in scope |
| `sign-out.ts`, `auth-redirect.ts`, `last-used-badge.ts`, `stop-impersonating.ts`, `error-toaster.ts` | one or two messages each | | SignedOut; Continue, SignIn; StoppedImpersonating | [SignOutDialog.component.tsx](../../../packages/access/web/src/Session/SignOutDialog.component.tsx), [LastLoginHint.component.tsx](../../../packages/access/web/src/SignIn/LastLoginHint.component.tsx) | Too small to be machines |
| `components/user/user-button.ts` | `Action`: Switch, Item, Link, Theme `:228` | 7 `:91` | ThemeChanged, PickedMenuItem | the shell's account menu (not read) | No; a menu is the kit's job |
| `forgot-password.ts`, `reset-password.ts`, `reset-link-sent.ts`, `verify-email-link.ts`, `magic-link/`, `anonymous/`, `phone-number/`, `siwe/`, `dash/` | link flows, magic link, guest, phone, wallet, dashboard activity | | | | n/a: the server does not compose them |

The whole list of tagged unions, 272 of them across 115 files, was pulled with one `awk` pass over `X` and
`components/user`; the table above groups them by view.

## 5. (c) `packages/core`: the pure helpers

`@better-auth-ui/core` is mostly not pure helpers: 135 of its source files import `@tanstack/query-core` (query and
mutation options, keys, retry). The pure part is `C/lib` and `C/config`.

| Helper | Where | What it does | Do we have it | Verdict |
| --- | --- | --- | --- | --- |
| `getSafeRedirectTo` | `C/lib/auth-redirect.ts:104-135` | A redirect target becomes a same-origin path or `/`; refuses backslashes, control characters, `//`, credentials in the URL | `SafeRedirectPath`, a schema, on the server ([Security.rules.ts](../../../apps/inventory/src/server/Security.rules.ts#L238)). Nothing in the browser | Have the rule. If a screen ever reads `redirectTo`, move the schema where both sides can import it. The control-character and backslash checks were not compared |
| `getAuthRedirectAction`, `getReauthenticationSignInURL`, `isReauthenticationSignInURL`, `getAuthLinkURL`, `getViewURL`, `getAuthCallbackURL` | `C/lib/auth-redirect.ts:6-76`, `:153-180` | Build "sign in, then come back here" and "sign in again to do this" addresses | None found | Take with routes, or not at all. The re-authenticate flag is the part with a use: it pairs with `ReauthenticationRequired` |
| `parseAuthResult`, `getAuthResultMessage`, `getSafeAuthRedirect` | `C/lib/auth-result.ts:111-351` | Classifies callback query parameters into flow (accountLinking, emailVerification, oauth, passwordReset, unknown), reason (13 values, `:10-23`), next action (6 values, `:25-31`) and intent | `socialReturn` reads the raw `error` parameter and nothing else ([SocialSignIn.atoms.ts](../../../packages/access/web/src/SignIn/SocialSignIn.atoms.ts#L42)); one sentence for every social failure ([AuthWords.data.ts](../../../packages/access/web/src/Access/AuthWords.data.ts)) | **Take**, as a schema that decodes the query into a tagged union, with a catalog for its words. A cancelled provider sign-in and an expired link should not read the same |
| `evaluatePasswordStrength` | `C/lib/password-strength.ts:44-111` | Score 0 to 4 and a level (empty, weak, fair, good, strong) from length, character classes, repeats and runs such as `abcd` or `qwerty`. Advisory only (`:63-68`) | None (grep for `strength` finds nothing). Our minimum is 12, maximum 128 ([AuthOptions.config.ts](../../../packages/access/host/src/AuthOptions.config.ts#L615-L616)) | **Take**, as a `.rules.ts` with a `LiteralKit` level. Their default minimum is 8; pass ours. Product decision first (section 8) |
| `isPasswordCompromisedError`, `PASSWORD_COMPROMISED_ERROR_CODE` | `C/lib/password-strength.ts:1-23` | Spots the breached-password code | Yes: the code is in `AuthRefusalCode` and has a sentence | Have |
| `validateEmailAddress`, `validateStringLength`, `validateMatchingValue`, `validateMinimumItems`, `validateAbsoluteUrl`, `validateAbsoluteUrlList`, `normalizeAuthFormServerError`, `getFormFieldErrors` | `C/lib/form-validation.ts:23-235` | Field checks returning `{ message }` | `@beep/schema/Email`, the form package, `readScalarForm` ([EmailCodeFlow.rules.ts](https://github.com/beep-effect/inventory-import/blob/42adec8bc8286d01da0018d8aa8b7c080837e31d/packages/access/web/src/SignIn/EmailCodeFlow.rules.ts)) | Have. Ours are schemas |
| `getAuthErrorCode`, `getAuthErrorBodyMessage`, `getAuthErrorMessage` | `C/lib/auth-error-message.ts:21-115` | Walks an error's `error` and `cause` chain for a code and picks words | `ClientAnswer` decodes the answer; `authSentence` picks the words | Have |
| `REAUTHENTICATION_REQUIRED_ERROR_CODES`, `isReauthenticationRequiredError` | `C/lib/auth-query-retry.ts:18-36` | `SESSION_NOT_FRESH`, `SESSION_EXPIRED` mean "sign in again" | Both codes are in `AuthRefusalCode`; nothing branches on them | **Take** as a guard on `BetterAuthRefused`, two lines |
| `createAuthQueryFetchOptions`, `shouldRetryAuthQuery`, `authQueryRetryDelay` and the rest of the file | `C/lib/auth-query-retry.ts:133-190` | TanStack retry policy | Atoms and Effect schedules | No |
| `createQrCodeSvgData` | `C/lib/qr-code.ts:10-57` | Encodes a string with `uqr` (border 4, error correction M) and returns one SVG path and the view-box size, so the value never becomes markup | None. Enrollment shows the setup key as text, taken from the `secret` parameter of the TOTP URI ([Authenticator.component.tsx](../../../packages/access/web/src/Session/Authenticator.component.tsx#L95)). The only QR code in the repository is a CLI reader | **Take** if a QR code is wanted. It needs `uqr` (`^0.1.3`, not installed here) or our own encoder; a new dependency is a decision ([docs/kit.md](../../../docs/kit.md#L478)) |
| `formatBackupCodesText` | `C/lib/backup-codes.ts:13-24` | The text of a backup-codes file: a heading with the site, a line of advice, the codes | Not checked whether ours offers a download | Take with a catalog entry, if a download is wanted |
| `downloadTextFile`, `printTextFile` | `C/lib/text-file.ts:14-94` | Save or print a text file from the browser | Not checked for an existing helper in `@inventory/client` | Look in the kit first |
| `getEmailProviderLink` | `C/lib/email-provider-links.ts:49-60` | "Open Gmail" from an address's domain, from the data file of `@mikkelscheike/email-provider-links` | None | Optional nicety; needs that package's data. Decision |
| `providerNames`, `getProviderName` | `C/lib/provider-names.ts:11-68` | Display names of social providers | [SocialSignIn.catalog.ts](../../../packages/access/web/src/SignIn/SocialSignIn.catalog.ts) | Have |
| `viewPaths` and its types | `C/lib/view-paths.ts:125-160` | auth: callback, error, redirect, sign-in, sign-up, forgot-password, reset-password, reset-link-sent, sign-out, verify-email; settings: account, security; admin: users | No auth routes | Names only, if the plan adds routes |
| `basePaths` | `C/lib/base-paths.ts:27` | `/auth`, `/settings` and the like | None | With the row above |
| `resolveAuthConfig`, `defaultAuthConfig`, `deepmerge` | `C/config/auth-config.ts:170-244`, `C/lib/utils.ts:254` | Merges caller options over defaults, plugins included | `SignInFeatures` is decoded with defaults on the schema (SF-5) | No. A deep merge of options is what SF-5 replaces |
| Additional fields (`getAdditionalFieldDefaultValues`, `parseAdditionalFieldValue`, `validateAdditionalFieldValue`, `formatAdditionalFieldValue`, `resolveInputType`) | `C/config/additional-fields-config.ts:161-349` | Configured extra sign-up and profile fields | None, none wanted | No |
| `resizeAvatar`, `fileToBase64`, `fileToAvatarDataUrl` | `C/lib/utils.ts:40-253` | Shrinks an image on a canvas to a data URL | None found | Only with a profile picture feature |
| Table state (`parseTableUrlState`, `serializeTableUrlState`, `getClampedTablePageIndex` and ten more) | `C/lib/table-state.ts:37-347` | Table sorting, filters and paging in the URL and storage | The data-table kit | No |
| `defineAuthLocale`, `matchAuthLocale`, `localizeAuthPlugins` | `C/lib/auth-locale.ts:27-148` | Picks a locale from an Accept-Language list | `@beep/locale` reader resolution ([docs/standards/locale.md](../../../docs/standards/locale.md)) | Have |
| `isTwoFactorRedirect`, `parseTwoFactorMethods` | `C/plugins/two-factor/two-factor-challenge.ts:44-61` (also `examples/effectcn-example/src/lib/auth/two-factor-methods.ts:30-43`) | Spots the two-factor answer and keeps only `totp`, `otp` | None; the plugin redirects | **Take**, as a schema on the sign-in answer |
| `isConditionalMediationAvailable`, `withPasskeyAutoFill` | `C/plugins/passkey/passkey-conditional-ui.ts` (re-exported at `E/passkey.ts:10-18`) | Whether the browser can offer passkeys in autofill | Not checked | Take if passkey autofill is wanted |
| API key expiry (`api-key-expiration.ts`, 79 lines), admin target guard (`isAdminTarget`), billing vendor adapters (845 lines) | `C/plugins/api-key`, `C/plugins/admin`, `C/plugins/billing` | Plugin-specific | Not read | Read when that screen is planned |

**Session grouping and user-agent parsing are not in core.** The React and HeroUI packages use `bowser`
(`packages/heroui/package.json:142`). The Effect example does it by hand, in the example and not the SDK: a table of
patterns for browser and system, a mobile test, and a relative date label
(`examples/effectcn-example/src/components/auth/settings/security-live-layer.ts:24-36`, `:54-97`). Ours stores `userAgent` on
the session row ([authRows.ts](../../../packages/access/host/src/internal/authRows.ts#L198)) and no screen reads it
(grep of the web packages). If an active-sessions screen is built, the by-hand version is the one to port: it adds no
dependency. The label "3 days ago" should come from our reader's formatters, not `Intl` called in place.

## 6. (d) `packages/locales` against our locale system

| | Theirs | Ours |
| --- | --- | --- |
| Languages | en-US, de-DE, es-ES, pt-BR, fr-FR (`packages/locales/package.json`, `exports`) | `en`, `es`, `es-MX`, and the preview `en-XA` ([LocaleTag.schema.ts](../../../packages/foundation/primitive/locale/src/LocaleTag.schema.ts#L25)) |
| Shape | One object of label keys to strings, three groups in core (`errors` 12 keys, `auth` 81, `settings` 49; `C/lib/localization.ts:2`, `:18`, `:274`) and one group per plugin, 568 keys over 21 plugins | A book per set of cases: `cases` (a schema), `en`, and a translation per language, checked by `satisfies Book<typeof Cases>` ([Catalog.ts](../../../packages/foundation/primitive/locale/src/Catalog.ts), [SignOut.catalog.ts](../../../packages/access/web/src/Session/SignOut.catalog.ts)) |
| Keys | Named for the place on screen: `forgotPasswordLink`, `needToCreateAnAccount`, `callbackExpiredLinkTitle` | Named for the case, with its facts as parameters: `Files { count }` |
| Variables | `{{provider}}`, `{{min}}`, `{{seconds}}`, replaced with `String.replace` (`C/lib/localization.ts:135`, `:230`, `:242`; `C/lib/backup-codes.ts:19`) | MessageFormat 2, plural branches in the message ([locale.md](../../../docs/standards/locale.md), "Writing a message") |
| Plurals | None. "Resend in {{seconds}}s" | `.match $count` |
| Provenance | None | Every translated entry records its English source hash, how it was made (`Written`, or `Model` with the model and day) and whether it was reviewed ([Entry.schema.ts](../../../packages/foundation/primitive/locale/src/Entry.schema.ts#L114), [AuthRefusal.catalog.ts](../../../packages/access/contract/src/Session/AuthRefusal.catalog.ts#L153-L160)) |
| How a translation is made | Hand-written files (`L/es-ES.ts`, 142 keys; `L/es-ES-plugins.ts`, 568 keys) | `bun run beep i18n fill --locale es`, which checks variables and plural branches against the English |

Plugin key counts, from one `grep -c` per `*-localization.ts` under `C/plugins`: organization 131, admin 66,
oauth-provider 63, sso 46, two-factor 41, agent-auth 34, api-key 33, billing 30, phone-number 22, dash 21, siwe 16,
device-authorization 15, email-otp 12, passkey 11, username 7, theme 5, delete-user 4, magic-link 4, multi-session
4, last-login-method 2, anonymous 1.

What is usable:

- **Not the structure.** A flat label map cannot satisfy `Book<Cases>`, has no plural branches, and its variables
  are not MessageFormat 2. The `locale-format` and `schema-messages` laws would refuse it
  ([locale.md](../../../docs/standards/locale.md), "Checking a change").
- **Not the files.** Nothing of theirs imports cleanly into a catalog.
- **The English, as a checklist.** The 710 keys are the fullest list of "what an auth screen has to say" we have:
  the thirteen callback results with a title and a description each (`C/lib/localization.ts:20-112`), the two-factor
  set (41), the organization set (131). Walk them when writing each screen's cases, so no state is left without
  words. Our voice differs (ours says what to do next: "Too many attempts. Wait a minute, then try again."), so the
  sentences are rewritten, not copied.
- **The Spanish, as a reviewer's reference only.** It is es-ES; ours is `es` with an `es-MX` fallback. Importing it
  would need an entry kind for "written by somebody else", which `Made` does not have. `i18n fill` already produces
  Spanish with provenance. A reviewer can read `L/es-ES.ts` beside a filled entry.
- German, French and Portuguese have no use while we ship three languages.

## 7. (e) Licence duties when MIT source is copied here

The licence is MIT, "Copyright (c) 2025 daveycodez" (the clone's `LICENSE`). Its one condition: the copyright
notice and the permission notice go "in all copies or substantial portions of the Software". The three packages'
own `package.json` files carry no `license` field and no `LICENSE` file; only the repository root does. The skill
file inside `packages/effect-ui` says `license: MIT`.

How this repository already records other people's code:

| Kind | Where | What is recorded |
| --- | --- | --- |
| Files copied unchanged from beep-effect | [vendor.json](../../../packages/foundation/modeling/utils/vendor.json) in each vendored package | Source repository, commit, path, licence, a hash per file; `bun run beep vendor check` compares. Each file's first line says "Vendored from beep-effect `<commit>`:`<path>` (MIT, see LICENSE). Do not edit" (`packages/foundation/modeling/utils/src/Str.ts:1`). `vendor sync` copies from beep-effect only ([docs/commands.md](../../../docs/commands.md#L715)) |
| Material taken from another MIT project and reworked | [LICENSE-brand.txt](../../../apps/inventory/public/LICENSE-brand.txt) | Names the source, lists each of our files that holds the material and what it took ("the mark's geometry"), then the full MIT text with the source's copyright line |
| Font files | [LICENSE-fonts.txt](../../../apps/inventory/public/LICENSE-fonts.txt) | Package, version, copyright notices, the licence text |
| Changes to an installed dependency | [docs/patches.md](../../../docs/patches.md) | One patch a defect, with a header. Not about copied source |
| Our own packages | a `LICENSE` in each ([packages/access/web/LICENSE](../../../packages/access/web/LICENSE)) | MIT, Benjamin's copyright; the package creator writes it ([new-packages.md](../../../docs/standards/new-packages.md#L82)) |

No standard was found that says when a port needs a notice (grep of `docs/` for "third-party", "attribution",
"notice"). The closest precedent for our case is `LICENSE-brand.txt`: reworked material, files listed.

What follows for a port:

- A machine or rule that follows theirs closely (same states, same scoring steps) is a substantial portion. It needs
  the notice. A screen that only shares an idea ("sign-in can end in a challenge") does not.
- The cheap, safe form is one notice file beside the package's `LICENSE`, on the model of `LICENSE-brand.txt`: the
  source (better-auth-ui at `11c508b`), the list of our files that hold ported material and what each took, then the
  MIT text with "Copyright (c) 2025 daveycodez".
- The vendor mechanism does not fit: it is for unchanged files from beep-effect, and a port changes every line.
- Where the notice goes and whether each ported file also says so in a comment is Benjamin's choice (section 8).
  This is a reading of the licence and of our precedent, not legal advice.

## 8. (f) Dependency, copy or port

### 8.1 Dependency: install `@better-auth-ui/effect-ui` (and so `@better-auth-ui/core`)

| Cost | Evidence |
| --- | --- |
| A peer pinned to another Effect | `effect: "4.2.0"` exact; ours `4.2.1` ([package.json](../../../package.json#L145)) |
| One day old, called a preview | Three versions, all 2026-12-16 (npm `time`); "The SDK preview covers" (`apps/docs/content/docs/effect-ui/index.mdx:38`); one commit of history (`906c71e`) |
| It is built on `effect/ui` `Command`, experimental, which a decision keeps out of these screens | `E/index.ts:1`; `node_modules/effect/dist/ui/Command.d.ts:653-679`; [decision of 2026-12-09](../../builder-runtime/decisions/2026-12-09-the-description-and-react-first-and-effect-ui-when-stable.md) |
| Its commands need `effect/ui` framework services to run | `Command.d.ts:688-697` |
| Core comes with it, and core needs a second state model | `@tanstack/query-core >=5.101.2` is a required peer of core, not optional (npm `peerDependenciesMeta` lists eleven optional peers; it is not one). 135 core files import it. Not installed here (`node_modules/@tanstack` has form, table, virtual, store). "A new dependency is a decision. A component that brings ... a second state model is written down with its cost, or is not added" ([docs/kit.md](../../../docs/kit.md#L478-L479)) |
| More required peers and dependencies | `@mikkelscheike/email-provider-links >=5.2.1` (required peer), `uqr`, `libphonenumber-js` (dependencies) |
| Size on disk | effect-ui 346 kB in 70 files; core 1.41 MB in 656 files; locales 600 kB in 31 files (npm `dist.unpackedSize`). Core's `package.json` has no `sideEffects` field, and effect-ui imports core's root barrel fourteen times, so what a bundler can drop was not measured |
| A second way to call Better Auth beside our driver | [CLAUDE.md](../../../CLAUDE.md), "Use what exists before building": a second one is Benjamin's decision |
| Coarser answers than we give today | Section 3.3 |
| Two of its areas need server routes we do not have | `/api/auth/account-settings`, `/api/auth/security-settings` (section 3.1) |
| It does not cover organizations, two-factor, passkey management, admin, API keys | Section 2 |
| No view comes with it | The views are a copy-in registry, not a package (`packages/effect-ui/skills/better-auth-ui-effect-ui/SKILL.md`) |

What it would buy: 6,472 lines of tests we do not write, and upstream fixes.

### 8.2 Copy: take their files into the repository, with the notice

Our laws refuse the files as written. Counts are over `E` (33 files):

| Law | What refuses | Count |
| --- | --- | --- |
| Effect imports: never from `"effect"` ([effect-imports.md](../../../docs/standards/effect-imports.md)) | `import { ... } from "effect"` | 32 import lines. `bun run beep laws imports --write` repairs these |
| No `async` function, no `await` (`promises:check`, [docs/laws.md](../../../docs/laws.md#L511-L515), [docs/building.md](../../../docs/building.md#L150)) | `async` | 43 |
| No `throw` ([docs/laws.md](../../../docs/laws.md#L464)) | `throw new Error` | 18 |
| SF-12, PascalCase members ([docs/laws.md](../../../docs/laws.md#L178-L184)) | `"signedIn"`, `"unconfirmed"`, `"reauthentication-required"`, `"sign-in"` and the rest | Most outcome unions (section 3.1) |
| SF-9, an error is `S.TaggedError` with its brand ([schema-first.md](../../../docs/standards/schema-first.md)) | `Data.TaggedError` | 3 (`E/index.ts:354-358`) |
| SF-1, SF-9: annotated keys, written-out `Encoded`, identity annotations | none present | every schema |
| Decoding that throws | `Schema.decodeUnknownSync` | 10 |

The example's views fail harder: raw `h.input` and `h.button` with class strings, where `bun run check` refuses a
raw `button` or `input` and any restyle outside the theme ([docs/ui.md](../../../docs/ui.md#L15-L22)). And they are
not React.

So a copy is either a rewrite (which is a port) or a set of ledger exceptions. An exception is Benjamin's to give.
The vendor route (`vendor.json`, files left out of the laws) exists only for beep-effect.

### 8.3 Port: write ours, taking the designs

| Cost | Size |
| --- | --- |
| A machine per flow in `<Stem>.state.ts`, with its property test | Their sign-in machine is 157 + 7 + 171 lines (`definition`, `init`, `update`). Ours carries written-out `Encoded` types, so more: [Upload.state.ts](../../../packages/catalog/web/src/Upload/Upload.state.ts) is over 630 lines for eight states |
| Driver additions | Outcome cases on a few calls (section 3.3), in [BetterAuthClient.service.ts](../../../packages/drivers/better-auth/src/BetterAuthClient.service.ts) and its schema |
| A few rules | Password strength (about 90 lines there), callback classifier (about 240), two guards |
| Words | New catalog cases per screen; Spanish by `i18n fill` |
| Tests | Ours to write. Their test names are a ready list of cases (`packages/effect-ui/tests`, 38 files) |
| Licence | One notice file (section 7) |
| Upstream | No updates arrive. The source is pinned by commit in the notice; re-read on a Better Auth upgrade |

What it buys: every law holds, nothing new is installed, the driver stays the one way to Better Auth, our sentences
stay, and the screens get the thing they lack, which is one state value per flow.

### 8.4 Recommendation

**Port.** In this order, each a slice that leaves the app working:

1. Driver: add the non-failure cases. `ChallengeRequired { methods }` on sign-in (email, username, One Tap), a
   cancelled passkey prompt, `ReauthenticationRequired` as a guard on `BetterAuthRefused`. Keep `BetterAuthRefused`
   and `authSentence` for refusals.
2. Machines for the flows we already show and hold as loose atoms: sign-in, sign-up, email code, reset password,
   verify address, change email, second factor, authenticator enrollment, passkeys, browser accounts, work account,
   device review, create organization. The table in 4.3 marks them **first**.
3. Rules: the callback classifier, then password strength if Benjamin wants the meter.
4. Machines for screens we do not have (active sessions, change password, linked accounts, delete account, API keys,
   invitations), each only when its screen is in the plan.

Keep better-auth-ui as a reference at `11c508b`. Install none of its packages.

## 9. Questions only Benjamin can answer

1. **Port, dependency or copy?** Lean: port (section 8). The two `effect/ui` decisions point the same way but were
   taken about other libraries.
2. **Do refusals stay errors with our sentences, with outcome cases added only where a flow branches?** Or does the
   driver move to outcome unions throughout, as theirs does? Lean: keep the error, add the cases.
3. **Does the second factor become a step inside sign-in?** Today the client plugin navigates to
   `/?verify=authenticator`. An in-flow challenge is what `ChallengeRequired` is for. It changes what the person
   sees. Lean: in-flow.
4. **A QR code at authenticator enrollment?** It needs `uqr` or our own encoder. A new dependency is his decision.
   Lean: yes, with `uqr` behind a rule file, keeping the text key beside it.
5. **A password strength hint while typing?** It never gates; the server's 12-character minimum and the breach check
   decide. Lean: yes.
6. **Where does the MIT notice live, and does each ported file say so?** Lean: one
   `LICENSE-better-auth-ui.txt` beside `packages/access/web/LICENSE`, on the `LICENSE-brand.txt` model, and one
   provenance line in each ported file.
7. **Which missing screens belong to this goal?** Active sessions, change password, linked accounts, delete account,
   API keys, pending invitations. Each has a machine ready to port and none is on screen today. Lean: active
   sessions and change password in; the rest named as later goals.

## 10. Not checked

- Nothing from the clone was installed, built or run. Its 38 SDK tests and 128 example tests were counted, not run.
- Whether `bun install` warns or fails on the `effect@4.2.0` peer against our `4.2.1`.
- Whether a `Command.Service` can be run from an atom by providing `effect/ui`'s framework services.
- The bundle cost of the three packages after tree-shaking. Only unpacked sizes were read.
- The history of the Effect variant before `906c71e`: the clone is shallow.
- How our sign-in and sign-out confirm the session afterwards; whether our browser client sets `redirect: "error"`,
  `cache: "no-store"` or `retry: 0`.
- Whether our email-code flow has a resend cooldown, and whether enrollment offers a backup-code download.
- Our `Username.value.ts` rules against theirs; the control-character checks of `SafeRedirectPath` against
  `getSafeRedirectTo`.
- `X/oauth-provider/consent`, `X/admin` beyond its schemas, `X/organization` beyond its tagged unions, and the
  plugin folders of `C/plugins` beyond their word counts.
- Whether screens for sessions, linked accounts, password change, account deletion or API keys exist outside
  `packages/access/web/src` and `apps/inventory/src/web`: only file names and one grep were read.
- The public docs pages at `https://better-auth-ui.com/docs/effect-ui` were read from their source under
  `apps/docs/content/docs/effect-ui`, not fetched.
- `bun run check` was not run. `bun run beep docs check` was, and passes with this file in place.
