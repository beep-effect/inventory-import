---
type: History
title: "The sign-in screen, one way at a time, with a work account entry"
description: "Benjamin called the hosted sign-in card a wall of forms. It now shows the password form, one group of other ways under a divider, and a quiet link to each way with a form of its own; single sign-on is offered where the site serves it."
---

# The sign-in screen, one way at a time

On 2026-12-09 Benjamin looked at the hosted sign-in page and called it unacceptable: one narrow card stacked the
password form, a passkey button narrower than the rest, Google, Microsoft, "Use a handoff code" and three open
email forms, two of whose buttons both read "Email me a code".

## What it shows now

- **The default view**: email or username, password, the one filled "Sign in", then "Create an account" where
  sign-up is open. Under a divider reading "Or", the other ways as one group of full-width outline buttons: a
  passkey, Google, Microsoft and "Sign in with your work account (SSO)", each only where the site serves it.
- **Quiet links**, each opening its own view with "Back to sign in": "Forgot your password?", "Email me a sign-in
  code instead" and "Verify your address" where email codes are served, and "Use a handoff code" always. Only one
  view is open at a time (`signInView`), and its one action is the filled button.
- **No two buttons share a label**: the sign-in code's is "Email me a sign-in code", the verification's "Email me a
  verification code", the reset's "Email me a reset code".
- **Single sign-on**: the work account view asks for the work email and posts it to `/api/auth/sign-in/sso` with
  `callbackURL` and `errorCallbackURL` of `/`, through the page's Better Auth client; the client's own redirect
  follows the address the server answers with. `ssoClient` adds only types, so the client was not given it.

## How the screen knows SSO is served

The SSO plugin is composed on the PostgreSQL store alone (`organizationSso`), which only the integration stage's
trial site runs. `SignInFeatures` gained `sso`, set by the trial site's access layer, so the D1 site never offers it.

## Not checked

No local check ran (the run's brief forbade them); hosted CI is the check. Nothing was seen on screen. The handoff
journey's labels ("Use a handoff code", "Code from your signed-in browser", "Sign in with handoff code") are kept.
With two providers registered for Prairie's one domain, an email alone starts whichever the plugin finds for it.
