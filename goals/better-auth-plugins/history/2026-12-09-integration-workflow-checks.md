---
type: History
title: "Integration workflow checks for steps 2 and 5–17"
description: "Which SPEC acceptance checks the integration workflow can run against the deployed trial stage, the one added on December 9, and why the rest cannot run there as the stage is composed."
---

# Integration workflow checks for steps 2 and 5–17

On 2026-12-09 every acceptance row of steps 2, 5, 6, 7, 8, 11, 12, 14, 15 and 17 was compared with what the
deployed trial stage serves. The workflow runs from `main` only, so none of these checks has run yet.

## Added

| Step | Check | Workflow step |
| --- | --- | --- |
| 14 | `bun run beep app auth trial-directory` runs through the deployed site's `/api/auth/scim/v2`. A credential of no configured directory is refused with 401. The command then creates the linked person (201) and creates the viewers group (201), after which D1 holds Dana as a Prairie viewer. It renames the group (200), removes and re-adds the member (200 each) and deletes the group (204). Deactivation (200) leaves D1 with Prairie removed and Northline kept. After reactivation (200), the directory reads the person as active. Deletion (204, then a 404 on read) again leaves D1 with Prairie removed and Northline kept. | "Run the directory lifecycle and read the roster back (step 14)", after `trial --prepare` |
| 14 (fixture) | `bun run beep app auth trial --prepare` seeds the synthetic roster and the Prairie directory binding. The run makes a masked random reviewer password beside the SCIM token. | "Prepare the synthetic roster and the Prairie directory binding" |

The SPEC's "a second directory refused" is checked here as a credential of no configured directory. The trial stage
configures one connection, so a second connection for the same organization cannot be registered there. The
[lifecycle test](../../../apps/inventory/test/server/ScimLifecycle.slow.test.ts) still covers that case in CI.
Restoring the Prairie membership in D1 after reactivation happens at Dana's next sign-in. That sign-in passes the
Turnstile widget, so the check stops at the directory's own reading.

## Not expressible on the trial stage

The trial's handler (`TrialSignIn.route.ts`) answers 404 for every path outside its browser list, SCIM and SSO. Every
password and email-code route passes the managed Turnstile widget. No scripted run can produce a valid widget
response, and treating a headless Chromium pass as evidence would be a fake.

| Step | Row | Why it cannot run on this stage |
| --- | --- | --- |
| 2 | Last Login Method | Needs a sign-in, which needs a valid Turnstile response. |
| 2 | i18n | A Spanish refusal from a route the trial serves needs a valid challenge first. The CAPTCHA refusal comes from the plugin's request hook, and whether i18n translates it was not verified. |
| 2 | Better Auth OpenAPI | `/api/auth/open-api/*` is outside the trial's browser list, so it answers 404. |
| 5 | CAPTCHA valid and reused | Needs a real widget token. The missing and invalid cases already run (`trial-challenge`). |
| 5 | Have I Been Pwned | The trial composes `pwnedPasswordCheck: false`, and sign-up is closed. |
| 6 | Username, Two Factor, Multi Session, One-Time Token | Each needs a signed-in session behind the widget. |
| 7 | Email OTP flows | The code request is behind the widget. Reading the delivered code needs the operator's Resend key, which the workflow does not hold. The stage also has no sender ([sender attempt](2026-12-09-integration-stage-resend-sender.md)). |
| 8 | Passkey | Enrolment needs a signed-in session behind the widget. |
| 11 | Teams, Team Permissions, Dynamic Access Control | Their `organization/*` routes are outside the trial's browser list (404), and they need a session. |
| 12 | Admin | `admin/*` is served, but it needs an operator's session behind the widget, and the stage names no operators. |
| 15 | OAuth Provider, JWT, MCP | `oauth2/*`, `jwks` and `token` are outside the browser list (404). A 404 from `token` would only reflect the trial's filter, not the JWT rule. |
| 17 | API Key, Agent Auth | Their routes are outside the browser list (404). |

These rows can run on the integration stage only if a scripted run can sign in. That takes either Cloudflare's
always-pass Turnstile test keys on that stage, or the stage serving the plugin routes. Each is a change to what the
stage proves.

## Stage origin and callback paths

The stage's origin is not fixed. When it has a Resend sender, it serves on the Worker's generated address,
`https://inventory-website-auth-integration-<suffix>.<account subdomain>.workers.dev`. The suffix comes from the first
apply and changes when the stage is destroyed and made again, which the workflow does on every run. The December 5
inbox stage was `inventory-website-auth-integration-w3ztwnuzmqqgthb5`. Better Auth's base path is `/api/auth`, so the
callbacks are:

- Google: `<origin>/api/auth/callback/google`
- Microsoft: `<origin>/api/auth/callback/microsoft`
- SSO with OIDC: `<origin>/api/auth/sso/callback/<providerId>`
- SSO with SAML: the plugin's assertion consumer service under `<origin>/api/auth/sso/saml2/sp/acs/<providerId>`, not verified against the installed version
