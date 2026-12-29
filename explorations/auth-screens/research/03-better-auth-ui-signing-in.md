---
type: Research
title: "better-auth-ui: everything a signed-out person meets"
description: "An inventory on 2026-12-16 (better-auth-ui at 11c508b, v1.7.36; our main at 42adec8bc8) of every better-auth-ui piece a signed-out person meets: the view router, sign-in, sign-up, sign-out, the redirect view, the password reset and verify views, the provider config, password strength and breach rejection, social buttons, magic link, email code, passkey and its autofill, One Tap, username, the second-factor challenge, captcha, last login method, anonymous, phone, wallet and work-account sign-in. Each has its files and line counts, what it draws, its states, its client calls, its accessibility details, its words, its ideas and its faults, and is matched to what our server composes and to our file in packages/access/web/src/SignIn with one of four marks."
---

# better-auth-ui: everything a signed-out person meets

Read on 2026-12-16 from the worktree `.claude/worktrees/auth-ui` (branch `auth-ui/exploration`, main at
`42adec8bc8`). better-auth-ui is the clone at HEAD `11c508b` (2026-12-16, v1.7.36, MIT). Nothing was installed
from it and none of its scripts ran. Nobody wrote app code.

Short names for paths inside the better-auth-ui clone, used in every table:

| Name | Path in the clone |
| --- | --- |
| `X` | `examples/start-shadcn-example/src/components/auth` |
| `L` | `examples/start-shadcn-example/src/lib/auth` |
| `C` | `packages/core/src` |
| `R` | `packages/react/src` |
| `D` | `apps/docs/content` |

A line count is `wc -l` on the file. Sibling reports cover what this one leaves out: our own auth surface
([01](01-our-auth-surface.md)), the organization screens ([05](05-better-auth-ui-organizations-and-clients.md)),
better-auth-ui's Effect variant ([06](06-better-auth-ui-in-effect.md)), our kit
([07](07-the-kit-for-auth.md)) and the rules a screen obeys ([08](08-the-rules-an-auth-screen-obeys.md)).

## What the plan must know

1. better-auth-ui gives one visual idea for the signed-out pages: a card 384 px wide with a title, one form, one
   filled button, the other methods as outline buttons under an "OR" rule, and one or two quiet links at the
   foot. Every view repeats it (`X/sign-in.tsx:140`, measured below). There is no page layout, brand panel or
   block around the card: the route wrapper is one `div` with `flex justify-center my-auto p-4 md:p-6`
   (`examples/start-shadcn-example/src/routes/auth/$path.tsx:31`), and the registry holds only components
   (`examples/start-shadcn-example/registry.metadata.json`, 54 items, none of type block).
2. Twenty-four of the signed-out files (the nineteen top-level views and helpers of `X`, and the challenge, email
   code, passkey button, username and work-account views) use React state hooks 45 times (`useState`, `useEffect`,
   `useMemo`, `useRef`, `useCallback`, `useId`, `useSyncExternalStore`; `grep`, imports left out, `wc -l`). They also rest on TanStack Query, TanStack Form, `sessionStorage` and sonner toasts. None of
   that can be copied here. What ports is the drawing, the states, the words and six small pure functions.
3. Our pages already have the plumbing that better-auth-ui spends most of its lines on: the server says what the
   site offers ([SignInFeatures.value.ts](../../../packages/access/contract/src/Session/values/SignInFeatures.value.ts):55),
   the view is a `LiteralKit` matched exhaustively
   ([SignInViewPanel.component.tsx](../../../packages/access/web/src/SignIn/SignInViewPanel.component.tsx):32),
   refusals are said in the app's own words by code
   ([AuthWords.data.ts](../../../packages/access/web/src/Access/AuthWords.data.ts):171), and sign-out asks about
   unsent work ([SignOutDialog.component.tsx](../../../packages/access/web/src/Session/SignOutDialog.component.tsx):39).
4. Where ours is plainly worse is the drawing of the steps that take a code. Ours is a bare text box, a generic
   failure line, and "Request another code" that throws the typed address away
   ([EmailCodeSignIn.screen.tsx](../../../packages/access/web/src/SignIn/EmailCodeSignIn.screen.tsx):33). Theirs
   is six slots that submit when full, a line naming the address, "Resend in 58s", and a separate "Use a different
   email" (`X/email-otp/email-otp.tsx:167-171`, `:196-204`, `:282-298`). Our kit already has the slot input and no
   auth screen uses it ([otp-input.tsx](../../../packages/foundation/ui-system/ui/src/components/otp-input.tsx),
   65 lines; `grep otp-input packages/access/web/src` finds nothing).
5. Our second-factor challenge is drawn outside the card frame as a bare `main` with a raw link
   ([Authenticator.component.tsx](../../../packages/access/web/src/Session/Authenticator.component.tsx):222-253).
   Theirs is the same card as sign-in (`X/two-factor/two-factor-challenge.tsx:207`).
6. Four pieces do not apply because the server does not compose them: magic link, anonymous, phone number and
   wallet sign-in. An emailed code as a second factor does not apply either: the server turns those two paths
   off ([Authenticator.config.ts](../../../packages/access/host/src/Authenticator.config.ts):186-192), and a
   recorded decision says why
   ([a lost second factor](../../../decisions/2026-12-05-a-lost-second-factor-is-recovery-codes-then-an-operator.md)).

## The files

Signed-out pieces only. The settings, organization and admin files of `X` are in report 05 and its siblings.

| Piece | File | Lines | Registry item |
| --- | --- | ---: | --- |
| Auth (the view router) | `X/auth.tsx` | 157 | `auth` |
| Callback and error result views | `X/auth-result.tsx` | 124 | `auth` |
| The form frame (root, text field, server error, submit button) | `X/auth-form.tsx` | 351 | `sign-in` |
| AuthProvider | `X/auth-provider.tsx` | 52 | `auth-provider` |
| Error toaster | `X/error-toaster.tsx` | 100 | `auth-provider` |
| SignIn | `X/sign-in.tsx` | 392 | `sign-in` |
| SignUp | `X/sign-up.tsx` | 574 | `sign-up` |
| Additional field renderer | `X/additional-field.tsx` | 724 | `additional-field` |
| Password strength meter | `X/password-strength-meter.tsx` | 80 | `sign-up` |
| SignOut | `X/sign-out.tsx` | 46 | `sign-out` |
| AuthRedirect | `X/auth-redirect.tsx` | 42 | `auth-redirect` |
| ForgotPassword | `X/forgot-password.tsx` | 166 | `forgot-password` |
| ResetLinkSent | `X/reset-link-sent.tsx` | 79 | `forgot-password` |
| ResetPassword | `X/reset-password.tsx` | 323 | `reset-password` |
| VerifyEmail | `X/verify-email.tsx` | 137 | `verify-email` |
| Open-your-mail button | `X/open-email-button.tsx` | 101 | `verify-email` |
| Code field | `X/otp-field.tsx` | 98 | `two-factor`, `email-otp` |
| Provider button and its group | `X/provider-button.tsx`, `X/provider-buttons.tsx` | 125, 67 | `sign-in` |
| Sign-in-again notice | `X/reauthentication.tsx` | 88 | `sign-in` |
| Hydration probe | `X/use-is-hydrated.ts` | 20 | several |
| Magic link form, sent view, switch button | `X/magic-link.tsx`, `X/magic-link-sent.tsx`, `X/magic-link-button.tsx` | 221, 83, 69 | `magic-link` |
| Email code sign-in, switch button | `X/email-otp/email-otp.tsx`, `X/email-otp/email-otp-button.tsx` | 347, 79 | `email-otp` |
| Verify email by code | `X/email-otp/verify-email-otp.tsx` | 257 | `email-otp` |
| Reset password by code (ask, then set) | `X/email-otp/forgot-password-otp.tsx`, `X/email-otp/reset-password-otp.tsx` | 162, 355 | `email-otp` |
| Passkey button | `X/passkey/passkey-button.tsx` | 91 | `passkey` |
| Username sign-in, username field | `X/username/sign-in-username.tsx`, `X/username/username-field.tsx` | 427, 159 | `username` |
| Second-factor challenge | `X/two-factor/two-factor-challenge.tsx` | 376 | `two-factor` |
| Last-used badge | `X/last-login-method/last-used-badge.tsx` | 42 | `last-login-method` |
| Guest button | `X/anonymous/anonymous-button.tsx` | 52 | `anonymous` |
| Phone sign-in, country field, switch button | `X/phone-number/phone-number.tsx`, `international-phone-field.tsx`, `phone-number-button.tsx` | 498, 127, 77 | `phone-number` |
| Phone password reset (ask, then set) | `X/phone-number/forgot-phone-number-password.tsx`, `reset-phone-number-password.tsx` | 123, 324 | `phone-number` |
| Wallet sign-in button | `X/siwe/sign-in-ethereum-button.tsx` | 175 | `siwe` |
| Work-account discovery by email | `X/sso/email-first-sign-in.tsx` | 467 | `sso` |
| After a good sign-in: on, or to the challenge | `L/use-sign-in-continuation.ts` | 52 | `two-factor` |
| Resend countdown | `L/use-resend-cooldown.ts` | 40 | `email-otp`, `two-factor` |
| Stored second-factor methods | `L/two-factor-methods.ts` | 83 | `two-factor` |
| Captcha slot and its token | `R/plugins/captcha-plugin.tsx`, `R/components/auth/fetch-options-provider.tsx` | 76, 115 | none (package) |
| One Tap prompt | `R/plugins/one-tap/one-tap-plugin.tsx` | 107 | `one-tap` (no files) |
| Passkey autofill hook | `R/plugins/passkey/hooks/use-passkey-auto-fill.ts` | 77 | none (package) |
| The route that mounts a view | `examples/start-shadcn-example/src/routes/auth/$path.tsx` | 35 | none |

The pure helpers under them, in `C`:

| Helper | File | Lines | What it is |
| --- | --- | ---: | --- |
| View paths | `C/lib/view-paths.ts` | 160 | Ten auth views and their path segments (`:32-81`); plugins add more by declaration merging (`:1-22`) |
| Config | `C/config/auth-config.ts` | 244 | One object: client, base paths, `emailAndPassword`, plugins, `redirectTo`, social providers, `navigate` (`:61-168`), defaults (`:170-203`) |
| Password settings | `C/config/email-and-password-config.ts` | 48 | `enabled`, `confirmPassword`, `forgotPassword`, lengths 8 to 128, `name`, `rememberMe`, `strengthMeter`, `requireEmailVerification` |
| Additional fields | `C/config/additional-fields-config.ts` | 349 | A field is described by data (`:80-154`): type, input kind, options, async `validate`, where it shows |
| Redirect safety | `C/lib/auth-redirect.ts` | 180 | `getSafeRedirectTo` keeps only a same-origin path (`:104-135`); `getAuthRedirectAction` (`:153-180`) |
| Callback result | `C/lib/auth-result.ts` | 351 | Reads `?error=` or `?result=` into reason, intent and one next action (`:127-263`) |
| Error to words | `C/lib/auth-error-message.ts` | 115 | Code and status to a sentence; a cancelled passkey or closed popup says nothing (`:71-86`) |
| Error presentation | `C/lib/auth-error-presentation.ts` | 20 | `inline`, `silent` or `toast` per call (`:3`) |
| Form validation | `C/lib/form-validation.ts` | 235 | Required, length, email, matching value (`:138-187`); server error into fields and form (`:94-136`) |
| Password strength | `C/lib/password-strength.ts` | 111 | Score 0 to 4 from length, character classes, repeats and runs (`:73-111`); breach code test (`:10-23`) |
| Mail provider link | `C/lib/email-provider-links.ts` | 60 | Domain to provider name and inbox address, from the `@mikkelscheike/email-provider-links` dataset (`:1`, `:49-60`) |
| Passkey autofill | `C/plugins/passkey/passkey-conditional-ui.ts` | 83 | Appends the `webauthn` token (`:23-37`); probes conditional mediation (`:63-83`) |
| Second-factor redirect | `C/plugins/two-factor/two-factor-challenge.ts` | 117 | Detects `twoFactorRedirect` (`:44-50`); narrows methods to `totp` and `otp` (`:57-61`) |
| Plugin contract | `C/lib/auth-plugin.ts`, `R/lib/auth-plugin.ts` | 96, 206 | A plugin adds views, fallback views, auth buttons, prompts, a captcha slot, fields (`R/lib/auth-plugin.ts:130-205`) |

## What each piece draws, and how it moves

| Piece | Draws | States and transitions |
| --- | --- | --- |
| Auth | Nothing of its own. Picks the view from `view` or from the path (`X/auth.tsx:80-84`). | Plugin override first, then a plugin fallback when password sign-in is off, then the built-in view (`:117-156`). A password-only view with password off redirects to sign-in (`:86-104`). An unknown view throws (`:150-154`). |
| SignIn | Card, title, email, password with an eye button, optional "Remember me", captcha slot, form error, "Sign In", plugin buttons, "OR", provider buttons, "Forgot password?", "Need to create an account? Sign Up" (`X/sign-in.tsx:140-390`). | Idle. Invalid field after touch (`X/auth-form.tsx:326-334`). Pending: every control off while any sign-in or sign-up runs (`X/sign-in.tsx:94-100`), spinner in the pressed button (`X/auth-form.tsx:269-271`). Refused: error inside the form, password kept (`D/topics/ui/components/sign-in.mdx:7`). Email not verified: address put in `sessionStorage`, then the verify view (`X/sign-in.tsx:123-131`). Good: on to `redirectTo`, or to the challenge (`L/use-sign-in-continuation.ts:38-48`). |
| SignUp | Card, name, email, extra fields above or below, password with eye and meter, optional confirm, captcha, "Sign Up", provider buttons, "Already have an account? Sign In" (`X/sign-up.tsx:175-570`). | As sign-in. Breached password: the sentence under the password box, not a toast (`X/sign-up.tsx:99-103`, `:385-387`). Good and verification required: to the verify view (`:107-114`). Good otherwise: `onSignUpSuccess` or `redirectTo` (`:115-119`). |
| SignOut | A centred spinner (`X/sign-out.tsx:45`). | Signs out on mount, once (`:36-43`). Success and failure both go to sign-in (`:22-33`). |
| AuthRedirect | A centred spinner (`X/auth-redirect.tsx:41`). | Waits for the session. Signed in: replaces the location with the safe target. Signed out: to sign-in carrying the target (`:28-38`, `C/lib/auth-redirect.ts:153-180`). |
| AuthCallback, AuthError | Card with an icon (check, warning triangle or cross), a title, one sentence and one button (`X/auth-result.tsx:87-114`). | Reads the query after hydration (`:33-36`). Thirteen reasons (`C/lib/auth-result.ts:10-23`) lead to six actions (`:25-31`): cancelled goes to sign-in, an expired reset link to forgot-password, a link conflict to account settings. |
| ForgotPassword | Card, email, captcha, "Send reset link", "Remember your password? Sign In" (`X/forgot-password.tsx:84-164`). | Sent: address stored, on to the sent view (`:59-62`). Refused: inline (`:55`). |
| ResetLinkSent | Card "Check your email", a line naming the address when known, the open-mail button, back link (`X/reset-link-sent.tsx:44-77`). | Address read from `sessionStorage` after hydration (`:35-41`). No address: a plain sentence and no button (`:54-59`). |
| ResetPassword | Card, new password with eye and meter, optional confirm, "Reset Password" (`X/reset-password.tsx:112-316`). | No `token` in the address: an error toast and away to sign-in (`:81-89`). Breached: under the field (`:62-68`, `:196`). Good: a success toast and to sign-in (`:69-72`). |
| VerifyEmail | Card, "Check your email for a verification link", open-mail button, "Resend in 60s" then "Resend" (`X/verify-email.tsx:82-135`). | Countdown from 60 on arrival (`:22`, `:51`, `:57-67`). Resent: toast, countdown again (`:72-75`). No stored address: only the sentence and the link (`:95`). |
| Open-your-mail button | "Open Gmail" with a QR icon. A tooltip shows a QR code of the same address for a phone (`X/open-email-button.tsx:66-99`). | Draws nothing when the domain is not a known provider (`:58`). |
| Code field | One label and N slots over one input (`X/otp-field.tsx:60-96`). | Typing or pasting keeps digits only (`:30-32`, `:75-80`). Full: `onComplete` (`:81-83`). Error under the slots (`:95`). |
| Provider buttons | One outline button per provider, with its icon. Layout by count: under four, stacked with "Continue with X"; four or more, a row of icons (`X/provider-buttons.tsx:29-39`, `:55-61`). | Redirect or popup (`X/provider-button.tsx:78-96`). Spinner replaces the icon on the pressed one (`:107`). All off while anything runs (`:70-76`, `:102`). |
| Magic link | Card, email, "Send Magic Link", "Continue with Password", providers (`X/magic-link.tsx`). Then "Check your email" with the address and the open-mail button (`X/magic-link-sent.tsx:45-81`). | Sent: address stored, on to the sent view (`X/magic-link.tsx:71-76`). |
| Email code sign-in | Step 1: email and "Send code". Step 2: "We sent a code to {email}", six slots, "Verify code", "Resend in 58s", "Use a different email" (`X/email-otp/email-otp.tsx:162-340`; seen, see below). | Send: step 2 and the countdown starts (`:96-100`). Full code: submits by itself (`:203`). Wrong code: slots cleared (`:105-108`). Social buttons hidden in step 2 (`:176`). Verify is off until six digits (`:153-156`). |
| Verify and reset by code | The same two-step shape. Reset adds new password, eye, meter and confirm in step 2 (`X/email-otp/reset-password-otp.tsx:205-331`). | Address carried between the ask view and the set view in `sessionStorage` (`X/email-otp/forgot-password-otp.tsx:62-63`). A wrong-length code says "Enter the 6-digit code" (`reset-password-otp.tsx:198`). |
| Passkey button | Outline button with a fingerprint icon, "Continue with Passkey" (`X/passkey/passkey-button.tsx:75-89`). Hidden on sign-up (`:72`). | Press: the browser's sheet (`:81`). On mount it also asks for passkeys in the autofill list (`:58-61`, `R/plugins/passkey/hooks/use-passkey-auto-fill.ts:58-76`). |
| Username sign-in | Sign-in with one box "Username", placeholder "Username or email" (`X/username/sign-in-username.tsx:199-232`). | A value with `@` goes to email sign-in, else to username sign-in (`:131-145`). |
| Username field | Box with an optional prefix and, at the end, a spinner, a check or a cross (`X/username/username-field.tsx:92-153`). | Asks the server 500 ms after typing stops (`:60-71`). |
| Second-factor challenge | Card "Two-Factor Authentication", one sentence for the chosen method, six slots or a backup-code box, "Trust this device", "Verify", then ghost buttons for the other methods, "Back to sign in" (`X/two-factor/two-factor-challenge.tsx:207-374`). | Three methods: authenticator, emailed code, backup code (`:48`, `:189-204`). Emailed code first shows "Email me a code" (`:299-310`), then slots and "Resend in Ns" (`:327-342`). Full code submits (`:266`). Wrong code clears (`:120-131`). Switching clears both boxes (`:154-158`). Good: on to `redirectTo` (`:101-107`). |
| Captcha | Whatever the host's `render` draws, centred above the submit button (`X/sign-in.tsx:321-323`). | Token goes out as the `x-captcha-response` header (`R/components/auth/fetch-options-provider.tsx:56-67`). After any failure the token is dropped and the widget reset (`:69-77`, `X/sign-in.tsx:86-88`). |
| One Tap | Nothing: a prompt slot that returns `null` (`R/plugins/one-tap/one-tap-plugin.tsx:91`). | Asks once on mount for the views named (`:44-52`). Good: session refreshed, on, or to the challenge (`:58-76`). |
| Last-used badge | A small "Last" pill on the top right corner of the matching control (`X/last-login-method/last-used-badge.tsx:30-41`; seen). | Shown only when the stored method matches (`:28`). Not on sign-up (`X/provider-button.tsx:122`). |
| Sign-in-again notice | An alert above the title: "Sign in again" and one sentence (`X/reauthentication.tsx:72-88`). | Shown when the address carries `reauthenticate=true` (`:16-22`, `C/lib/auth-redirect.ts:74-76`). |
| Guest button | Outline button "Continue as guest" (`X/anonymous/anonymous-button.tsx:34-50`). | Press, then on. |
| Phone sign-in | Country picker, number, then slots; or number and password (`X/phone-number/phone-number.tsx:229-490`). | Code mode and password mode, switched by a ghost button (`:100-104`, `:443-444`). |
| Wallet button | Outline button "Continue with Ethereum"; a dialog asks for an email when the plugin wants one (`X/siwe/sign-in-ethereum-button.tsx:75-172`). | Rejected in the wallet says nothing (`C/lib/auth-error-message.ts:82-86`). |
| Work-account discovery | Sign-in that first asks only "Email", with "Enter your work email to continue." and "Continue with email" (`X/sso/email-first-sign-in.tsx:199-266`). | Provider found: off to it (`:144-148`). Not found (404): the password step opens with the address as the card's description and a status line (`:102-107`, `:200`, `:284-288`). "Use a different email" starts over (`:185-189`). |

## Client calls and the Better Auth plugin each needs

The file and line give the client method. The path is given where a file of ours names it; elsewhere it is
"path not checked".

| Piece | Client method | Server side |
| --- | --- | --- |
| SignIn | `signIn.email` (`C/mutations/sign-in-email-mutation.ts:27`) | Core. `/sign-in/email` ([TrialTurnstile.config.ts](../../../packages/access/host/src/TrialTurnstile.config.ts):52) |
| SignUp | `signUp.email` (`C/mutations/sign-up-email-mutation.ts:27`) | Core. `/sign-up/email` (same file, `:55`). Breach refusal needs `haveIBeenPwned` (`C/lib/password-strength.ts:3-9`) |
| SignOut | `signOut` (`C/mutations/sign-out-mutation.ts:29`) | Core |
| AuthRedirect | `getSession` (`C/queries/auth/session-query.ts:46`) | Core |
| Provider buttons | `signIn.social` (`C/mutations/sign-in-social-mutation.ts:26`), `signIn.popup` (`C/mutations/sign-in-oauth-popup-mutation.ts:39`) | Core social providers. The popup call is Better Auth 1.7's experimental one (`D/topics/ui/plugins/captcha.mdx:23`) |
| ForgotPassword, ResetPassword | `requestPasswordReset` (`C/mutations/request-password-reset-mutation.ts:25`), `resetPassword` (`C/mutations/reset-password-mutation.ts:26`) | Core, by emailed link. `/request-password-reset` (TrialTurnstile.config.ts:57) |
| VerifyEmail | `sendVerificationEmail` (`C/mutations/send-verification-email-mutation.ts:25`) | Core, by emailed link |
| Email code sign-in | `emailOtp.sendVerificationOtp` with `type: "sign-in"` (`C/plugins/email-otp/send-verification-otp-mutation.ts:20`, `X/email-otp/email-otp.tsx:123-126`), `signIn.emailOtp` (`C/plugins/email-otp/sign-in-email-otp-mutation.ts:21`) | `emailOTP`. `/email-otp/send-verification-otp`, `/sign-in/email-otp` (TrialTurnstile.config.ts:54-56) |
| Verify and reset by code | `emailOtp.verifyEmail` (`verify-email-otp-mutation.ts:21`), `emailOtp.requestPasswordReset` (`request-password-reset-otp-mutation.ts:22`), `emailOtp.resetPassword` (`reset-password-otp-mutation.ts:20`) | `emailOTP`. Paths not checked |
| Magic link | `signIn.magicLink` (`C/plugins/magic-link/sign-in-magic-link-mutation.ts:26`) | `magicLink`. Path not checked |
| Passkey | `signIn.passkey`, with `autoFill: true` for the autofill request (`C/plugins/passkey/sign-in-passkey-mutation.ts:30`, `R/plugins/passkey/hooks/use-passkey-auto-fill.ts:67-70`) | `@better-auth/passkey`. Paths not checked |
| Username | `signIn.username` (`C/plugins/username/sign-in-username-mutation.ts:33`), `isUsernameAvailable` (`is-username-available-mutation.ts:35`) | `username`. `/sign-in/username` (TrialTurnstile.config.ts:53) |
| Second factor | `twoFactor.verifyTotp`, `twoFactor.sendOtp`, `twoFactor.verifyOtp`, `twoFactor.verifyBackupCode` (`C/plugins/two-factor/*-mutation.ts`, lines 20, 24, 21, 21) | `twoFactor`. `/two-factor/send-otp`, `/two-factor/verify-otp` ([Authenticator.config.ts](../../../packages/access/host/src/Authenticator.config.ts):188-189); the other two paths in [Authenticator.atoms.ts](../../../packages/access/web/src/Session/Authenticator.atoms.ts):263 |
| One Tap | `oneTap` (`C/plugins/one-tap/prompt-one-tap-mutation.ts:14`) | `oneTap` |
| Captcha | A header on the calls above | `captcha`, with the endpoints it guards listed on the server (`D/topics/ui/plugins/captcha.mdx:21`) |
| Last login method | `getLastUsedLoginMethod` on the client (`R/hooks/auth/use-last-login-method.ts:45`) | `lastLoginMethod`: a cookie |
| Guest | `signIn.anonymous` (`C/plugins/anonymous/sign-in-anonymous-mutation.ts:23`) | `anonymous` |
| Phone | `phoneNumber.sendOtp`, `phoneNumber.verify`, `signIn.phoneNumber`, `phoneNumber.requestPasswordReset`, `phoneNumber.resetPassword` (`C/plugins/phone-number/*-mutation.ts`) | `phoneNumber`, and an SMS sender |
| Wallet | `siwe.nonce`, `siwe.verify` (`C/plugins/siwe/siwe-mutation-options.ts:31`, `:47`) | `siwe`, and a wallet connector in the page |
| Work account | `signIn.sso` with `email` and `loginHint` (`C/plugins/sso/sign-in-sso-mutation.ts:20`, `X/sso/email-first-sign-in.tsx:144-148`) | `sso`. A 404 means no provider for that domain (`X/sso/email-first-sign-in.tsx:103`) |

## Accessibility details

| Detail | What better-auth-ui does | Evidence |
| --- | --- | --- |
| Autocomplete tokens | `email` and `current-password` on sign-in; `name`, `email`, `new-password` on sign-up; `new-password` on both reset boxes; `username` on the username box; `one-time-code` on every code box, backup code included; `tel-national` on the phone box. | `X/sign-in.tsx:193`, `:245`; `X/sign-up.tsx:229`, `:271`, `:346`, `:444`; `X/reset-password.tsx:156`, `:250`; `X/username/sign-in-username.tsx:226`; `X/otp-field.tsx:66`; `X/two-factor/two-factor-challenge.tsx:240`; `X/phone-number/international-phone-field.tsx:109` |
| Passkey autofill token | With the passkey plugin on, `webauthn` is appended as the last token: `email webauthn`, `current-password webauthn`, `username webauthn`. Seen in the live page. | `C/plugins/passkey/passkey-conditional-ui.ts:5-10`, `:23-37`; live docs demo, `plugins/passkey` |
| Conditional mediation | Started once on mount, only when the browser says it can. Its failures are silent. | `R/plugins/passkey/hooks/use-passkey-auto-fill.ts:58-76`; `C/plugins/passkey/sign-in-passkey-mutation.ts:53-66` |
| Field errors | A `div role="alert"` under the box, `aria-invalid` on the box, shown after the box was touched. | Live Storybook, sign-in with a bad email; `X/auth-form.tsx:50-59`, `:326-334` |
| Error tied to its box | `aria-describedby` is set on forgot-password, magic link and email code. It is missing on sign-in and sign-up. | `X/forgot-password.tsx:117`; `X/magic-link.tsx:146`; `X/email-otp/email-otp.tsx:227`; live: sign-in email box has no `aria-describedby` |
| Focus after a failed submit | The first control that is `aria-invalid` or `:invalid` takes focus on the next frame. | `X/auth-form.tsx:40-48`, `:176`, `:185-187` |
| Submit button | `aria-busy` while sending; `disabled` and `aria-disabled` while sending or validating. | `X/auth-form.tsx:260-267` |
| Server error and typing | A server error on a field is dropped when that field is typed in. | `X/auth-form.tsx:96-117`, `:188-198` |
| Password reveal | An icon button inside the box, `aria-label` and `title` "Show password" or "Hide password". The input type flips; the value does not change. | `X/sign-in.tsx:265-282`; live: type goes from `password` to `text` |
| Strength meter | The bars are `aria-hidden`. A `p aria-live="polite"` says "Password strength: Weak". | `X/password-strength-meter.tsx:60`, `:72-77`; live Storybook |
| Code entry | One real input under the slots, `inputMode="numeric"`, `maxLength` six, digits only on type and on paste. | `X/otp-field.tsx:63-83`; live: one input, `maxlength` 6, `autocomplete` `one-time-code` |
| Resend cooldown | 60 seconds, as a disabled button that reads "Resend in 58s". It starts on arrival at the verify view and after each send. | `L/use-resend-cooldown.ts:6`, `:14-40`; `X/verify-email.tsx:22`, `:51`; live Storybook |
| Disabled links | A switch link is given `aria-disabled`, `tabIndex -1` and a click guard while something runs. | `X/magic-link-button.tsx:48-52`; `X/email-otp/email-otp-button.tsx:58-62` |
| Icon-only provider buttons | The provider's name in an `sr-only` span. | `X/provider-button.tsx:118-120` |
| Status lines | The "no provider for this address" line is `role="status"`. | `X/sso/email-first-sign-in.tsx:285` |
| Moving focus between steps | Not done. No view moves focus to the code slots or to the new title when the step changes. `autoFocus` is a prop the built-in views never set. | `X/otp-field.tsx:67-68`; no `focus()` call in `X/email-otp/email-otp.tsx` or `X/two-factor/two-factor-challenge.tsx` |

## The words

All from `C/lib/localization.ts` (the `auth` block, lines 113-272) and each plugin's `*-localization.ts`.

| Where | Words |
| --- | --- |
| Titles | "Sign In", "Sign Up", "Forgot Password", "Reset Password", "Verify Email", "Check your email", "Two-Factor Authentication" |
| Labels and placeholders | "Email" / "m@example.com", "Password" / "Password", "Name" / "Name", "Confirm password" / "Confirm your password", "New password", "Username" / "Username or email", "Code", "Authenticator code", "Emailed code", "Backup code", "Remember me", "Trust this device" |
| Buttons | "Sign In", "Sign Up", "Send reset link", "Reset Password", "Continue with {{provider}}", "Send code", "Verify code", "Verify", "Email me a code", "Resend", "Resend in {{seconds}}s", "Open {{provider}}", "Send Magic Link", "Continue as guest", "Continue with email" |
| Links | "Forgot password?", "Need to create an account? Sign Up", "Already have an account? Sign In", "Remember your password? Sign In", "Already verified your email? Sign In", "Use a different email", "Back to sign in", "Use your authenticator app", "Use an emailed code", "Use a backup code" |
| Field errors | "This field is required", "Please enter a valid email address", "Must be at least {{min}} characters", "Must be at most {{max}} characters", "Passwords do not match", "Enter the {{length}}-digit code" |
| Password | "Password strength", "Weak", "Fair", "Good", "Strong", "This password has appeared in a data breach. Pick a different one." |
| After a send | "We sent a code to {{email}}", "We sent a password reset link to {{email}}", "We sent a magic link to {{email}}", "Check your email for a verification link", "Scan to open {{provider}} on your phone" |
| Callback results | "Authentication was cancelled" / "No changes were made. You can try again when you are ready."; "This link has expired" / "Request a new link and use the most recent message in your inbox."; "Email verified"; "This account is already connected"; "Sign-up is unavailable"; "Email address unavailable" / "The provider did not share an email address. Try another sign-in method." (`C/lib/localization.ts:20-112`) |
| General errors | "Something went wrong. Please try again.", "Too many attempts. Please wait and try again.", "Please sign in again to continue.", "Allow popups in your browser, then try signing in again." (`:3-8`) |
| Last used | "Last used", "Last" |
| Separator | "OR" |

Three of these cannot be used as written here. A recorded decision keeps every refusal in the app's own sentence,
never Better Auth's text
([sign-in refusals](../../../decisions/2026-12-03-sign-in-refusals-are-said-in-the-apps-words.md)). Our box
sentences are decided ("Give your email.",
[what the boxes say](../../../decisions/2026-11-29-what-the-sign-in-and-sign-up-boxes-say.md)). And "We sent a
code to {{email}}" states that a code went out, while our request must not reveal which addresses have accounts
([only a verified account](../../../decisions/2026-12-05-only-a-verified-account-resets-its-password-by-code.md));
ours says "If this address can sign in, check its inbox for a six-digit code."
([EmailCodeSignInSteps.component.tsx](https://github.com/beep-effect/inventory-import/blob/42adec8bc8286d01da0018d8aa8b7c080837e31d/packages/access/web/src/SignIn/EmailCodeSignInSteps.component.tsx):69).

## Seen on screen

Three live sources, each at 1440 by 900 and 390 by 844. Scripts and the 200-odd screenshots are in the session
scratchpad (`03-demos.mjs`, `03-live.mjs`, `03-sb.mjs`, `shots/03-*.png`), not in the repository.

| Source | Address | What it has |
| --- | --- | --- |
| Docs demos (shadcn) | `https://better-auth-ui.com/docs/shadcn/components/auth/sign-in` and its neighbours | Live cards for sign-in, sign-up, forgot-password, reset-password, verify-email, auth, passkey, username, magic-link. Light and dark both seen. |
| Storybook (shadcn) | `https://better-auth-ui.com/storybook/shadcn/iframe.html?id=shadcn-ui-components-auth--sign-in-preview` and 12 more ids | Adds email code (step 2), phone, guest, last login method, One Tap, captcha, the sign-in-again notice. Seen in light only: the frame stayed on class `light` under a dark colour scheme. |
| Demo app | `https://demo.better-auth-ui.com/auth/sign-in` | The HeroUI build, not shadcn (page title "Start HeroUI Example"). Has the callback and error views. `/auth/two-factor`, `/auth/email-otp`, `/auth/magic-link-sent` and `/auth/phone-number` answer "Not Found". |

What was read off the pages:

| Observation | Value |
| --- | --- |
| Card width | 384 px at 1440; 324 px (docs) and 342 px (Storybook) at 390. No sideways scroll at 390 (`scrollWidth` 390). |
| Card height, sign-in with two providers | 467 px. Sign-up 514 px, 545 px with the meter showing. Forgot-password 228 px. Verify-email 141 px, 178 px with the resend button. |
| Box and button height | 32 px for inputs, the submit button and provider buttons. The eye button is 24 px. Foot links are 17 to 20 px tall. |
| Input text size | 14 px at 1440 and 16 px at 390, so a phone does not zoom on focus. The code input is 32 px text. |
| Title element | A `div` (`data-slot="card-title"`). No `h1` to `h4` exists inside any card, in the docs demos or in Storybook. |
| Bad email, then leaving the box | "Please enter a valid email address" in red under the box, the box outlined red, `aria-invalid="true"`, the label red. The card grows 28 px. |
| Sign-up, password "abc" | "Must be at least 8 characters" and "Password strength: Weak" with one red bar of four. |
| Sign-up, password "abcdefghj" (nine lower-case letters) | "Password strength: Weak". |
| Sign-up, a 24-character mixed password | "Password strength: Strong", four green bars. |
| Email code, step 2 | "Sign In", "We sent a code to ada@example.com", "Code", six joined slots, "Verify code" greyed, "Resend in 58s" greyed, "Use a different email", then the sign-up line. |
| Last login method | A grey "Last" pill sits on the top right corner of "Continue with GitHub", half outside the button. |
| Sign-in-again notice | A bordered box above the title: "Sign in again", "Please sign in again to verify it's you before continuing." |
| Dark (docs demos) | Near-black card on black, a light filled primary button, outline buttons with a faint border. Same layout as light. |
| Callback views (HeroUI demo) | `/auth/error?error=access_denied`: "Authentication was cancelled", one sentence, "Sign In". `/auth/error?error=expired_token&flow=password-reset`: "This link has expired", "Forgot Password". `/auth/callback?result=email_verified`: "Email verified". |

Not seen on screen: the second-factor challenge (no docs demo, no story, not in the demo app), the work-account
discovery view, the wallet dialog, reset-link-sent with an address, the open-mail button and its QR tooltip, any
pending state, any server refusal. Our own screens were not opened in this run.

## Ideas worth taking

| # | Idea | Where it is | Why it is worth it here |
| --- | --- | --- | --- |
| 1 | One card shape for every signed-out step, the second-factor challenge and the result views included. | `X/sign-in.tsx:140`, `X/two-factor/two-factor-challenge.tsx:207`, `X/auth-result.tsx:88` | Our challenge leaves the card and the app's frame (Authenticator.component.tsx:228). |
| 2 | One filled button; every other way in is an outline button under one rule; links only at the foot. | `X/sign-in.tsx:327-362`, seen | Ours lists up to four quiet text buttons plus a hint under the outline group ([OtherSignInMethods.component.tsx](../../../packages/access/web/src/SignIn/OtherSignInMethods.component.tsx):40-71). |
| 3 | Code slots that submit when full and clear when wrong. | `X/otp-field.tsx:81-83`, `X/email-otp/email-otp.tsx:105-108`, `:203` | One press fewer on four of our flows. The kit has the part (otp-input.tsx). |
| 4 | Resend keeps the address and counts down; changing the address is a second, separate control. | `X/email-otp/email-otp.tsx:282-298`, `L/use-resend-cooldown.ts` | Ours has one control that does the second thing under the first one's name. |
| 5 | The step says which address it is about. | `X/email-otp/email-otp.tsx:167-171` | Ours never shows the address back. The wording must stay conditional (see The words). |
| 6 | Password reveal button. | `X/sign-in.tsx:265-282` | Ours has none on any password box (SignInForms.component.tsx:133-141, `:185-191`). |
| 7 | Strength hint as a pure function plus four bars and a polite live line; it never blocks. | `C/lib/password-strength.ts:73-111`, `X/password-strength-meter.tsx` | Our only help is a hint sentence ([SignInForms.component.tsx](../../../packages/access/web/src/SignIn/SignInForms.component.tsx):342-344). |
| 8 | `webauthn` as the last autocomplete token, and a silent conditional request on mount. | `C/plugins/passkey/passkey-conditional-ui.ts`, `use-passkey-auto-fill.ts` | A passkey then appears in the browser's own suggestion list on our username box. Our server asks for resident keys ([Passkey.config.ts](../../../packages/access/host/src/Passkey.config.ts):24). |
| 9 | A cancelled ceremony says nothing: a dismissed passkey sheet, a closed popup, a rejected wallet prompt. | `C/lib/auth-error-message.ts:71-86` | Ours prints a failure line on any passkey failure ([Passkey.component.tsx](../../../packages/access/web/src/Session/Passkey.component.tsx):43-47). |
| 10 | Callback results as a closed set of reasons, each with a title, a sentence and one next action. | `C/lib/auth-result.ts:10-31`, `:127-263` | Ours has one sentence for every provider failure (AuthWords.data.ts:66; [SocialSignIn.atoms.ts](../../../packages/access/web/src/SignIn/SocialSignIn.atoms.ts):42-46). The set is a tagged union waiting to be written. |
| 11 | While one way in is running, every way in is off, and only the pressed button spins. | `X/sign-in.tsx:94-100`, `X/provider-button.tsx:107` | Ours disables per control: a social button does not know the password form is sending (SocialSignIn.component.tsx:46). |
| 12 | Provider icons on the social buttons. | `X/provider-button.tsx:68`, `:107`; seen | Ours are words only (SocialSignIn.component.tsx:42-50). |
| 13 | "Last" as a badge on the control. | `X/last-login-method/last-used-badge.tsx` | Ours is a full sentence under the control ([LastLogin.catalog.ts](../../../packages/access/web/src/SignIn/LastLogin.catalog.ts):15-25). |
| 14 | Open-your-mail button after a send. | `X/open-email-button.tsx`, `C/lib/email-provider-links.ts` | Saves the switch to the mail tab. It needs a provider table: a dependency, or a short list of our own. |
| 15 | Work-account discovery that falls back with the address kept and a status line. | `X/sso/email-first-sign-in.tsx:102-107`, `:284-288` | Ours shows one alert and keeps the person on the work-account view ([WorkAccountSignIn.component.tsx](../../../packages/access/web/src/SignIn/WorkAccountSignIn.component.tsx):47-51). |
| 16 | A same-origin check on any return address. | `C/lib/auth-redirect.ts:78-135` | Needed the day a signed-out person must come back to a consent or device page. Today our callback address is the fixed `/` ([BetterAuthClient.service.ts](../../../packages/drivers/better-auth/src/BetterAuthClient.service.ts):406). |
| 17 | Each view has its own address. | `C/lib/view-paths.ts:32-81` | Ours holds the view in an atom ([SignIn.atoms.ts](../../../packages/access/web/src/SignIn/SignIn.atoms.ts):60): a refresh returns to the password form, and no email can link to a step. |

## Faults

| # | Fault | Evidence |
| --- | --- | --- |
| 1 | No heading element. The title is a `div`, so a screen reader finds no heading on any auth page. | Live: no `h1` to `h4` in any card; `X/sign-in.tsx:143-147` uses `CardTitle` |
| 2 | Targets are small: 32 px controls, a 24 px eye button, 17 px links. | Measured, see Seen on screen |
| 3 | Step changes do not move focus. After "Send code" the keyboard is left on a button that no longer exists. | `X/email-otp/email-otp.tsx:193-206`; no `focus()` in the file |
| 4 | Errors are tied to their box on some forms and not on sign-in or sign-up. | `X/forgot-password.tsx:117` against `X/sign-in.tsx:189-206` |
| 5 | The code field is labelled twice: a `label` and the same text as `aria-label`. | `X/otp-field.tsx:61`, `:65` |
| 6 | The strength score is coarse: nine lower-case letters and three letters both read "Weak". | Live Storybook; `C/lib/password-strength.ts:84-110` |
| 7 | The meter's colours are palette classes (`bg-amber-500`, `bg-sky-500`, `bg-emerald-500`), which our check refuses. | `X/password-strength-meter.tsx:16-21`; [CLAUDE.md](../../../CLAUDE.md), "UI, in short" |
| 8 | A missing reset token is a toast and a silent move to sign-in. The person never sees a page that says the link is bad. | `X/reset-password.tsx:81-89` |
| 9 | Success is said in a toast that outlives the page change ("Password reset successfully", "Verification email sent!"). | `X/reset-password.tsx:70`; `X/verify-email.tsx:73` |
| 10 | The address travels between views in `sessionStorage` under five keys. A new tab, or private mode, loses it and the view degrades. | `X/sign-in.tsx:125`; `X/forgot-password.tsx:60`; `X/magic-link.tsx:72`; `C/plugins/sso/sso-email.ts:1`; `C/plugins/two-factor/two-factor-challenge.ts:18-19`, `:72-83` |
| 11 | Sign-out is a page that signs out when it is opened. Any link to it signs the person out, with no question. | `X/sign-out.tsx:36-43` |
| 12 | A server's own message is shown when it has one. | `C/lib/auth-error-message.ts:103-106` |
| 13 | The view router throws on an unknown view and matches paths by scanning object keys. | `X/auth.tsx:76-84`, `:150-154` |
| 14 | 45 React state hooks, TanStack Query for every call, TanStack Form, context providers, and a toaster that patches the query cache's `onError`. | Count in "What the plan must know", 2; `X/error-toaster.tsx:23-58`; `R/components/auth/fetch-options-provider.tsx:39-103` |
| 15 | Views are long and repeat each other: the email box, the password box with its eye and the provider block are written out again in sign-in, username sign-in, work-account sign-in and phone sign-in. | `X/sign-in.tsx` 392, `X/username/sign-in-username.tsx` 427, `X/sso/email-first-sign-in.tsx` 467, `X/phone-number/phone-number.tsx` 498 lines |
| 16 | The docs say the second factor guards password sign-in only and that a code sign-in skips it. That is not true of our server, which also challenges a code sign-in. | `D/topics/ui/plugins/two-factor.mdx:32`; Authenticator.config.ts:178 |
| 17 | The docs advise leaving the client's `twoFactorPage` unset because it forces a full page load. Ours sets it. | `D/topics/ui/plugins/two-factor.mdx:127`; [browserClient.ts](../../../packages/drivers/better-auth/src/internal/browserClient.ts):47 |

## Matched to our server and our files

Marks: **take the design**, **take one detail**, **already ours**, **not applicable**.

| Piece | Our server | Our file | Mark | What is taken, or why not |
| --- | --- | --- | --- | --- |
| Auth, the view router | One page at `/`; the views are ours | [SignInView.value.ts](../../../packages/access/web/src/SignIn/values/SignInView.value.ts):21, SignInViewPanel.component.tsx:32-39 | already ours | A `LiteralKit` with an exhaustive match is stricter than a key scan that throws. One detail is open: an address per view (idea 17). |
| SignIn | Password, username, captcha, 2FA composed | [SignInForms.component.tsx](../../../packages/access/web/src/SignIn/SignInForms.component.tsx) (583), [SignIn.form.ts](../../../packages/access/web/src/SignIn/SignIn.form.ts) (506) | take the design | The card's order and weight (ideas 1, 2, 11), the reveal button (6), the `webauthn` token (8). Our form layer, words and atoms stay. |
| SignUp | Open, invited or closed, told by the server (SignInFeatures.value.ts:102) | SignInForms.component.tsx:106-162 | take one detail | Reveal button and strength hint. Confirm-password is not taken: nothing asks for it. Our fourth box, the organization name, has no counterpart. |
| Additional fields | None | SignIn.form.ts:190-262 (three schema classes) | not applicable | Our forms are schemas; a field described by runtime data is the opposite of schema-first. |
| Password strength | Minimum 12 ([AuthOptions.config.ts](../../../packages/access/host/src/AuthOptions.config.ts):615) | Hint only (SignInForms.component.tsx:342-344) | take the design | The pure score with our minimum, four bars in theme tokens, one polite live line. Whether to show it at all is Benjamin's. |
| Breach rejection | `haveIBeenPwned` (AuthOptions.config.ts:690) | SignIn.form.ts:363-367 puts `PASSWORD_COMPROMISED` on the password box | already ours | On sign-up. In reset-by-code the same refusal is the flow's alert line, not the box's ([ResetPassword.screen.tsx](../../../packages/access/web/src/SignIn/ResetPassword.screen.tsx):63): one detail to take. |
| SignOut | Core | [SignOutDialog.component.tsx](../../../packages/access/web/src/Session/SignOutDialog.component.tsx) (71) | not applicable | Ours asks first and counts unsent files and decisions, by a recorded decision ([sign-out](../../../decisions/2026-12-03-sign-out-erases-what-the-browser-kept-and-asks-if-something-is-unsent.md)). A page that signs out on arrival would undo it. |
| AuthRedirect | Callback fixed at `/` (BetterAuthClient.service.ts:406, `:424`) | None | take one detail | Only `getSafeRedirectTo`, and only if a return address is ever added. Whether the consent and device pages need one was not checked. |
| AuthCallback, AuthError | `errorCallbackURL: "/"` (BetterAuthClient.service.ts:406) | SocialSignIn.atoms.ts:42-46, one sentence (AuthWords.data.ts:66) | take the design | The closed set of reasons with one next action each, as a tagged union said in our words (idea 10). |
| ForgotPassword, ResetLinkSent, ResetPassword by link | No link reset: `emailOTP` overrides it (AuthOptions.config.ts:1002-1017); `grep sendResetPassword` in that file finds nothing | None | not applicable | Our reset is by code. |
| Reset password by code | `emailOTP`, verified accounts only | [ResetPassword.screen.tsx](../../../packages/access/web/src/SignIn/ResetPassword.screen.tsx) (88), [EmailCodeFlow.component.tsx](https://github.com/beep-effect/inventory-import/blob/42adec8bc8286d01da0018d8aa8b7c080837e31d/packages/access/web/src/SignIn/EmailCodeFlow.component.tsx) (155) | take the design | Slots, the address shown, resend with countdown, reveal and strength on the new password (ideas 3 to 7). |
| VerifyEmail by link | Not served: `overrideDefaultEmailVerification: true` (AuthOptions.config.ts:1017) | None | not applicable | Ours verifies by code. |
| Verify email by code | `emailOTP` | [VerifyAddress.screen.tsx](../../../packages/access/web/src/SignIn/VerifyAddress.screen.tsx) (58) | take the design | The same code step as above. |
| AuthProvider config | The server tells the page what is on (SignInFeatures) | SignInFeatures.value.ts:55-115 | already ours | Ours is decoded from the server, so the page cannot offer what the stage does not serve. Theirs is typed by hand in the client. |
| Form frame | Our form layer | [Form.component.tsx](../../../packages/foundation/ui-system/form/src/Form.component.tsx):51-55, `:292-297` | already ours | Per-box problems, focus on the first invalid box, a waiting submit button. One detail: five of our views bypass it with a raw `form` and one generic alert (EmailCodeFlow.component.tsx:143; WorkAccountSignIn.component.tsx:35; Authenticator.component.tsx:56). |
| Error toaster, error words | Refusals by code in our words | AuthWords.data.ts:171-193, [EmailCode.rules.ts](https://github.com/beep-effect/inventory-import/blob/42adec8bc8286d01da0018d8aa8b7c080837e31d/packages/access/web/src/SignIn/EmailCode.rules.ts):19-36 | already ours | Theirs can show the server's text, which a decision forbids here. One detail: say nothing for a cancel (idea 9). |
| Social buttons | Google and Microsoft, verified accounts only ([SocialSignIn.config.ts](../../../packages/access/host/src/SocialSignIn.config.ts):57-63) | [SocialSignIn.component.tsx](../../../packages/access/web/src/SignIn/SocialSignIn.component.tsx) (76) | take one detail | Icons, the spinner on the pressed button, all ways off together. Two providers need no layout switch. Popup mode is not taken: it cannot carry the captcha header (`D/topics/ui/plugins/captcha.mdx:23`). |
| Magic link | Not composed | None | not applicable | No `magicLink` plugin on the server. |
| Email code sign-in | `emailOTP`, six digits, sign-up off (AuthOptions.config.ts:1011-1015) | [EmailCodeSignIn.screen.tsx](../../../packages/access/web/src/SignIn/EmailCodeSignIn.screen.tsx) (44), [EmailCodeSignInSteps.component.tsx](https://github.com/beep-effect/inventory-import/blob/42adec8bc8286d01da0018d8aa8b7c080837e31d/packages/access/web/src/SignIn/EmailCodeSignInSteps.component.tsx) (95) | take the design | Ideas 3, 4 and 5. Their "We sent a code" sentence is not taken. |
| Passkey button | `passkey`, on stages with an HTTPS origin (SignInFeatures.value.ts:67-70) | [Passkey.component.tsx](../../../packages/access/web/src/Session/Passkey.component.tsx):35-50 | take one detail | Silence on cancel, and the icon. |
| Passkey autofill | Resident keys required (Passkey.config.ts:24) | None. Our boxes say `username` and `current-password` (SignInForms.component.tsx:181, `:188`) | take the design | The token and the silent request on mount (idea 8), as an atom mounted by the sign-in form. |
| One Tap | `oneTap`, sign-up off (SocialSignIn.config.ts:97) | SocialSignIn.component.tsx:33, SocialSignIn.atoms.ts:20-28 | already ours | Mounted as an atom. Whether a One Tap sign-in that needs a second factor reaches our challenge was not checked. |
| Username sign-in | `username` ([Username.config.ts](../../../packages/access/host/src/Username.config.ts):97) | SignInForms.component.tsx:181 ("Email or username"), SignIn.form.ts:437 | already ours | Same split on the typed value. The availability field belongs to the account settings, outside this report. |
| Second-factor challenge: authenticator and backup code, trust | `twoFactor`, ten backup codes, trust on (Authenticator.config.ts:171-175) | [Authenticator.component.tsx](../../../packages/access/web/src/Session/Authenticator.component.tsx):222-253, Authenticator.atoms.ts:259-269 | take the design | The card, slots that submit, the other method as a ghost button, trust under the code, "Back to sign in" as a button of the kit. Ours today: a bare `main`, a text box, the trust box above the code, a raw `a href="/"`. |
| Second-factor challenge: emailed code | Off: `/two-factor/send-otp` and `/two-factor/verify-otp` are disabled (Authenticator.config.ts:188-189) | None | not applicable | A decision keeps the way back to recovery codes, then an operator. The methods list and its storage go with it. |
| Captcha | Turnstile on six paths (TrialTurnstile.config.ts:47-58) | [TurnstileChallenge.component.tsx](../../../packages/access/web/src/SignIn/TurnstileChallenge.component.tsx) (34), [Turnstile.browser.ts](../../../packages/access/web/src/SignIn/Turnstile.browser.ts):20-36 | already ours | Ours takes the token from a same-origin frame and reloads it after each take. One detail: theirs sits just above the submit button; ours is the first thing in the card (SignInForms.component.tsx:423). |
| Last login method | `lastLoginMethod` with our cookie name (AuthOptions.config.ts:763-764) | [LastLoginHint.component.tsx](../../../packages/access/web/src/SignIn/LastLoginHint.component.tsx) (30), LastLogin.catalog.ts | take one detail | The badge on the control in place of the sentence under it. A wording choice, so Benjamin's. |
| Sign-in-again notice | Session end is known to the shell | [SignedIn.component.tsx](../../../apps/inventory/src/web/Shell/SignedIn.component.tsx):156-160 (`Ended`) | already ours | How `Ended` is drawn was not read. |
| Guest | Not composed | None (the nearest thing is "Try the purchasing example", SignInForms.component.tsx:230-241) | not applicable | No `anonymous` plugin. |
| Phone | Not composed | None | not applicable | Decided out ([phone number](../../../decisions/2026-12-05-phone-number-is-out-of-the-better-auth-goal.md)). |
| Wallet | Not composed | None | not applicable | No `siwe` plugin. |
| Work-account discovery | `sso` on some stages (SignInFeatures.value.ts:89-93) | [WorkAccountSignIn.component.tsx](../../../packages/access/web/src/SignIn/WorkAccountSignIn.component.tsx) (62) | take one detail | Keep the typed address and say why when no provider answers (idea 15). Making the whole page email-first is a product choice, below. |
| Open-your-mail button | Any flow that sends mail | None | take one detail | After a code is asked for. Needs a provider table. The QR tooltip is not taken. |
| Code field | Six digits (AuthOptions.config.ts:1011) | A plain `Input` with `pattern="[0-9]{6}"` (EmailCodeFlow.component.tsx:69-77) | take the design | Through the kit's own slot input, which no auth screen uses yet. |
| Page layout or block around the card | None | The shell's frame ([SignedIn.component.tsx](../../../apps/inventory/src/web/Shell/SignedIn.component.tsx):164) | not applicable | better-auth-ui has none to take. |

## What only ours has

So the plan does not lose them: the test accounts card
([TestAccountsCard.component.tsx](../../../packages/access/web/src/SignIn/TestAccountsCard.component.tsx), 71
lines), the handoff code view (SignInView.value.ts:21-28), "Continue as" for an account still signed in
(SignedIn.component.tsx:159), the first-organization page
([CreateOrganization.screen.tsx](https://github.com/beep-effect/inventory-import/blob/fbfa23dbde635fd6d86fe0ccc2ae46ef0806b0ff/packages/access/web/src/SignIn/CreateOrganization.screen.tsx), 98 lines)
and its waiting twin, the typed values that travel from sign-in to sign-up and back
(SignInForms.component.tsx:363-383), Reload in place of the button when the client code did not load
([SignInSubmit.component.tsx](../../../packages/access/web/src/SignIn/SignInSubmit.component.tsx):19-26), and
loading Better Auth's client only when the person reaches for the page (SignInForms.component.tsx:567-568).

## Not checked

- The second-factor challenge, work-account discovery, wallet dialog and open-mail button were read in source
  only: no live page shows them.
- Storybook stories were seen in light only.
- No pending state and no server refusal was seen on screen. Nothing was submitted to their servers.
- Our own sign-in screens were not opened in this run; every statement about them is from source.
- The server paths behind `emailOtp.verifyEmail`, `emailOtp.requestPasswordReset`, `emailOtp.resetPassword`,
  passkey, magic link, guest, phone, wallet and work-account sign-in.
- Which path our `auth.requestPasswordReset` calls
  ([Auth.browser.ts](../../../packages/access/web/src/Access/Auth.browser.ts):61).
- Whether a One Tap or passkey sign-in on our server can answer with a second-factor redirect, and what our page
  does then.
- Whether the consent and device pages need a return address after sign-in.
- The HeroUI, Solid and React Native variants, the email templates of the registry (`otp-email` and five more),
  the locale packs (`packages/locales`), and better-auth-ui's own tests.
- The additional-field renderer beyond its list of input kinds (`X/additional-field.tsx:185-394`).
- Contrast ratios, screen-reader output and keyboard order were not measured; the accessibility table is from
  attributes in source and in the live DOM.
