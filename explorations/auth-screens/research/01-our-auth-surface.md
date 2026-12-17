---
type: Research
title: Our auth surface in code, capability by capability
description: A census on 2026-12-16 (main at 42adec8bc8) of every sign-in, account, organization and machine-grant capability the server composes, which stages serve it, the screen a person reaches it by, the states that screen draws, and the capabilities that have a server and no screen.
---

# Our auth surface in code, capability by capability

Read from the worktree `.claude/worktrees/auth-ui` (branch `auth-ui/exploration`, main at `42adec8bc8`) on
2026-12-16. Read in full: every component and atoms file of `packages/access/web/src` (100 files without tests,
9,821 lines), the 20 files of `apps/inventory/src/web/Shell` that touch sign-in, the host's auth configuration, the
contract, the driver's browser client, `docs/auth.md` and `goals/better-auth-plugins/SPEC.md`. Files skimmed only are
listed under "Not checked". "Seen on screen" means the local dev server of this worktree in the headless browser,
signed in as the test admin. Nothing in the repository was changed besides this file.

The frontmatter has no `date` key: the docs tool's `ResearchFrontmatter` is closed to `type`, `title`,
`description`, `tags` and `terms`
([DocumentType.schema.ts](../../../packages/tooling/tool/cli/src/commands/Docs/DocumentType.schema.ts):446-453), so
the date is in the description.

## What the plan must know

1. **There is no account page.** Every account setting is a dialog opened from the avatar menu in the sidebar
   footer. The menu holds 15 items on every real stage (corrected by
   [report 09](09-claims-checked.md): 19 needs every flag on at once, which no stage serves): three themes, four languages, four test accounts, up to seven settings
   dialogs and sign out ([AppSidebar.component.tsx](../../../apps/inventory/src/web/Shell/AppSidebar.component.tsx)
   :283-384).
2. **Three stage classes serve three different sets of routes**, and the flags in `SignInFeatures` cover only part
   of the difference. A screen built for one stage calls routes that answer 404 on another.
3. **Many capabilities have a server and no screen.** Checked by grep, zero lines in browser code: the list of
   sessions, ending a session, changing a password while signed in, linked accounts, API keys, connected apps,
   OAuth clients, SSO connections, SCIM, agent grants, operator actions, billing, renaming an organization.
4. **On a D1 stage a person who forgot their password has no way back in on screen.** The reset form needs the
   email code plugin, which the D1 construction turns off.
5. **The code has four ways to call Better Auth from the browser, four copies of the email code step state, and
   most words outside a catalogue.** Three files are `Book` catalogues. The rest of the words are inline or in one
   English-only record file.

## The three stage classes

| Class | Where | How it is built | What it serves |
| --- | --- | --- | --- |
| D1 | local `bun run dev`, pull request previews, production, staging while its store is D1 or Standby | `signIn` with `signInCodes: O.none()` ([WorkerApp.layer.ts](../../../apps/inventory/src/server/WorkerApp.layer.ts):104-113) | Every route of every plugin whose `stores` is `Both`. No allowlist. No email code, passkey, authenticator, SSO, account recovery, SCIM or agent auth: those are `Postgres` only ([AuthComposition.config.ts](../../../packages/access/host/src/AuthComposition.config.ts):88). |
| PostgreSQL staging | staging when `STAGING_AUTH_STORE=Postgres` binds `AUTH_DATABASE` ([Inventory.stack.ts](../../../packages/infra/src/Inventory.stack.ts):587-597) | `trialSignIn`, an allowlist | The exact paths of `browserPaths` (:62-118) and the prefixes `/api/auth/organization/` and `/api/auth/api-key/` (:119) in [TrialSignIn.route.ts](../../../packages/access/host/src/TrialSignIn.route.ts). Sign-up is closed (`mayCreateAccount`, :293). Organization create and delete are closed (:155). |
| Integration | the pinned Worker with `AUTH_TRIAL_PLUGIN_ROUTES=on` ([authIntegration.ts](../../../packages/infra/src/internal/authIntegration.ts):105) | `trialSignIn` plus plugin routes | The staging list plus the prefixes open-api, admin, mcp, oauth2, device, `.well-known`, agent, capability, host and seven exact paths ([TrialSignIn.route.ts](../../../packages/access/host/src/TrialSignIn.route.ts):126-144). |

Whether live staging is on PostgreSQL today was not checked.

The stores of each plugin declaration:

| Declaration | Stores | Evidence |
| --- | --- | --- |
| OAuth provider, MCP, JWT, device grant | Both | [McpIssuer.config.ts](../../../packages/access/host/src/McpIssuer.config.ts):99 |
| API keys (organization and personal) and their rules | Both | [OrganizationKeys.config.ts](../../../packages/access/host/src/OrganizationKeys.config.ts):57, [KeyRules.config.ts](../../../packages/access/host/src/KeyRules.config.ts):237 |
| Operators (admin plugin) | Both | [Operators.config.ts](../../../packages/access/host/src/Operators.config.ts):421 |
| Username | Both | [Username.config.ts](../../../packages/access/host/src/Username.config.ts):144 |
| Accounts on this browser (multi session) | Both | [browserAccounts.ts](../../../packages/access/host/src/internal/browserAccounts.ts):135 |
| Browser handoff (one-time token) | Both | [BrowserHandoff.config.ts](../../../packages/access/host/src/BrowserHandoff.config.ts):89 |
| Email codes | Both in the declaration, but the D1 Worker passes none | [AuthOptions.config.ts](../../../packages/access/host/src/AuthOptions.config.ts):1000, [WorkerApp.layer.ts](../../../apps/inventory/src/server/WorkerApp.layer.ts):109 |
| One Tap, Turnstile, billing, Dub | Both, each only when its keys are set | [SocialSignIn.config.ts](../../../packages/access/host/src/SocialSignIn.config.ts):98, [TrialTurnstile.config.ts](../../../packages/access/host/src/TrialTurnstile.config.ts):60, [OrganizationBilling.config.ts](../../../packages/access/host/src/OrganizationBilling.config.ts):279, [DubLead.config.ts](../../../packages/access/host/src/DubLead.config.ts):148 |
| Authenticator (two factor) | Postgres | [Authenticator.config.ts](../../../packages/access/host/src/Authenticator.config.ts):185 |
| Passkey | Postgres | [Passkey.config.ts](../../../packages/access/host/src/Passkey.config.ts):28 |
| Account recovery | Postgres | [AccountRecovery.config.ts](../../../packages/access/host/src/AccountRecovery.config.ts):62 |
| SSO | Postgres | [Sso.config.ts](../../../packages/access/host/src/Sso.config.ts):33 |
| SCIM | Postgres | [DirectoryHandoff.adapter.ts](../../../packages/access/host/src/DirectoryHandoff.adapter.ts):226 |
| Agent auth | Postgres | [AgentAuth.config.ts](../../../packages/access/host/src/AgentAuth.config.ts):314 |

## The feature flags

`SignInFeatures` travels in the session answer. It has eleven fields
([SignInFeatures.value.ts](../../../packages/access/contract/src/Session/values/SignInFeatures.value.ts):57-102).

| Flag | Says | Set on D1 | Set on the PostgreSQL stages |
| --- | --- | --- | --- |
| `testAccounts` | the one-click test accounts | local dev only | no |
| `widgetSiteKey` | Turnstile is on | no | yes ([AuthTrial.layer.ts](../../../apps/inventory/src/server/AuthTrial.layer.ts):114) |
| `passkey` | passkeys | no | yes (:109) |
| `authenticator` | authenticator app | no | yes (:110) |
| `emailCode` | email codes | no | when mail delivery is bound (:111) |
| `googleClientId` | Google and One Tap | when the keys are set | when the keys are set |
| `microsoft` | Microsoft | when the keys are set | when the keys are set |
| `sso` | work account sign-in | no | yes (:113) |
| `pwnedPasswordCheck` | breached password check | by setting | by setting |
| `canCreateOrganization` | a new account may found an organization | by setting | closed |
| `signUp` | Open, Invited or Closed | by setting | closed |

How they are computed:
[SessionIdentity.adapter.ts](../../../packages/access/host/src/SessionIdentity.adapter.ts):133-148.

**No flag exists** for username, accounts on this browser, handoff, sessions, change password, linked accounts, API
keys, operators, billing, connected apps, the device page or agent auth. A screen for any of them has nothing to
read to know whether the stage serves it.

## The census

"Served" uses D (D1), P (PostgreSQL staging), I (integration). Endpoints are under `/api/auth` unless they start
`/api/v1`. "Clicks" counts from any signed-in page. The avatar menu is the button in the sidebar footer.

### Signed out

| Capability | Endpoints | Served | Flag | Screen and path | States drawn | States lacking |
| --- | --- | --- | --- | --- | --- | --- |
| Password sign-in | `POST /sign-in/email` | D P I | none | The sign-in page, first thing shown ([SignInForms.component.tsx](../../../packages/access/web/src/SignIn/SignInForms.component.tsx)) | fields, button waiting, refusal sentence, last-used hint | no spinner on the page; no "forgot password" on D1 |
| Username sign-in | `POST /sign-in/username` | D P I, where a username directory is wired ([WorkerApp.layer.ts](../../../apps/inventory/src/server/WorkerApp.layer.ts):87) | none | The same field, labelled "Email or username" (:181) | as above | the label does not change where no directory is wired |
| Sign-up | `POST /sign-up/email`, then `POST /organization/create` | D | `signUp`, `canCreateOrganization` | "Create an account" on the sign-in page, 1 click (:223) | fields, waiting, field errors, closed sentence (:79) | no email verification step (`requireEmailVerification: false`, [AuthOptions.config.ts](../../../packages/access/host/src/AuthOptions.config.ts):618) |
| Email code sign-in | `POST /email-otp/send-verification-otp`, `POST /sign-in/email-otp` | P I | `emailCode` | A link under the form, 1 click ([OtherSignInMethods.component.tsx](../../../packages/access/web/src/SignIn/OtherSignInMethods.component.tsx):40-42) | ask address, enter code, alert | no resend timer, no done state (it signs in) |
| Reset password by code | `POST /email-otp/request-password-reset`, `POST /email-otp/reset-password` | P I | `emailCode` | A link under the form, 1 click ([ResetPassword.screen.tsx](../../../packages/access/web/src/SignIn/ResetPassword.screen.tsx)) | ask, code plus new password, done, alert | no screen on D1 at all |
| Verify address | `POST /email-otp/send-verification-otp`, `POST /email-otp/verify-email` | P I | `emailCode` | A link under the form, or avatar menu, "Verify email", 2 clicks | ask, code, done, alert | nothing says whether the address is already verified |
| Passkey sign-in | `POST /passkey/generate-authenticate-options`, `POST /passkey/verify-authentication` | P I | `passkey` | A button on the sign-in page ([Passkey.component.tsx](../../../packages/access/web/src/Session/Passkey.component.tsx):45) | button, failure sentence | no waiting state |
| Google, Microsoft | `POST /sign-in/social`, `GET /callback/google`, `/callback/microsoft` | D P I when keys are set | `googleClientId`, `microsoft` | Buttons on the sign-in page ([SocialSignIn.component.tsx](../../../packages/access/web/src/SignIn/SocialSignIn.component.tsx)) | buttons, refusal read from `?error=` | no account is created (`disableSignUp`), and the refusal does not say so by provider (not checked on screen) |
| Google One Tap | `POST /one-tap/callback` | D P I when keys are set | `googleClientId` | Google's own prompt | prompt | none of ours |
| Work account (SSO) | `POST /sign-in/sso`, `/sso/*` callbacks | P I | `sso` | "Work account" button, then a form, 1 click ([WorkAccountSignIn.component.tsx](../../../packages/access/web/src/SignIn/WorkAccountSignIn.component.tsx)) | idle, refusal, "Opening your organization's sign-in page…" | no spinner |
| Second step after a password | `POST /two-factor/verify-totp`, `POST /two-factor/verify-backup-code` | P I | `authenticator` | The address `/?verify=authenticator` ([SignIn.screen.tsx](../../../packages/access/web/src/SignIn/SignIn.screen.tsx):27-33) | code field, trust this browser, recovery code switch, one generic failure sentence | no way to it but the redirect; a raw `<a href="/">` to start again ([Authenticator.component.tsx](../../../packages/access/web/src/Session/Authenticator.component.tsx):250) |
| Handoff code, redeem | `POST /browser-handoff/redeem` | D P I | none | "Use a handoff code" on the sign-in page, 1 click | field, failure sentence | no waiting state |
| Continue as a remembered account | `GET /browser-accounts/remaining`, `POST /browser-accounts/continue` | D P I | none | A card above the sign-in form ([ContinueAsAccount.component.tsx](../../../packages/access/web/src/Session/ContinueAsAccount.component.tsx)) | card or nothing | not seen on screen |
| Turnstile | `GET /api/sign-in-challenge` | P I | `widgetSiteKey` | An iframe in the form ([TurnstileChallenge.component.tsx](../../../packages/access/web/src/SignIn/TurnstileChallenge.component.tsx)) | iframe | not seen on screen |
| Test accounts | `POST /sign-in/email` with the local password | local D1 | `testAccounts` | A card under the sign-in form and a group in the avatar menu | list, one button each | none |
| Found an organization after sign-in | `POST /organization/create` | D | `canCreateOrganization` | Shown when the account has no organization ([SignedIn.component.tsx](../../../apps/inventory/src/web/Shell/SignedIn.component.tsx):177-180) | field, spinner, refusal with reference, reload offered | none |
| Wait for an organization | none | D P I | `canCreateOrganization` false | The same place ([WaitForOrganization.component.tsx](../../../packages/access/web/src/SignIn/WaitForOrganization.component.tsx)) | a sentence and sign out | no way to ask an admin |

### The signed-in person's own account

| Capability | Endpoints | Served | Flag | Screen and path | States drawn | States lacking |
| --- | --- | --- | --- | --- | --- | --- |
| Theme | none (local) | all | none | Avatar menu, radio, 2 clicks | chosen mark | none |
| Language | `PUT /api/v1/identity/language` | all | none | Avatar menu, radio, 2 clicks | chosen mark | no failure state seen |
| Authenticator app, enroll | `GET /authenticator/settings`, `POST /two-factor/enable`, `POST /two-factor/verify-totp` | P I | `authenticator` | Avatar menu, "Authenticator app", a dialog, 2 clicks ([Authenticator.component.tsx](../../../packages/access/web/src/Session/Authenticator.component.tsx):179-186) | loading sentence, failure sentence, enabled sentence, password or email confirmation, setup key, ten recovery codes | no retry on failure; no QR code (the key is text, :98); no copy or download of the codes; no turn off; no new codes (both closed on the server) |
| Account activity (authenticator resets) | `GET /account-recovery/activity` | P I | `authenticator` | Inside the same dialog ([RecoveryHistory.component.tsx](../../../packages/access/web/src/Session/RecoveryHistory.component.tsx):138-152) | loading, failure with retry, empty, list | none |
| Passkeys | `GET /passkey/list-user-passkeys`, `POST /passkey/generate-register-options`, `POST /passkey/verify-registration`, `POST /passkey/delete-passkey` | P I | `passkey` | Avatar menu, "Passkeys", a dialog, 2 clicks ([Passkey.component.tsx](../../../packages/access/web/src/Session/Passkey.component.tsx):57-114) | loading, failure with retry, empty, list, add, remove failure | Remove has no confirmation; no rename (closed on the server) |
| Accounts on this browser | `GET /browser-accounts/list`, `POST /browser-accounts/remember`, `/select`, `/remove` | D P I | none | Avatar menu, a dialog, 2 clicks ([BrowserAccounts.component.tsx](../../../packages/access/web/src/Session/BrowserAccounts.component.tsx):55-131) | loading, failure with retry, list, switch, sign one out, the whole sign-in page inside the dialog (:74) | a sign-in page nested in a dialog; no empty state (there is always one account) |
| Sign in on another browser | `POST /browser-handoff/start` | D P I | none | Avatar menu, a dialog, 2 clicks ([BrowserHandoff.component.tsx](../../../packages/access/web/src/Session/BrowserHandoff.component.tsx):30-66) | button, code in a read-only field, failure | no copy button, no countdown for the three minutes |
| Sign-in username | `GET /username/current`, `POST /username/claim` | D P I where wired | none | Avatar menu, a dialog, 2 clicks ([UsernameDialog.component.tsx](https://github.com/beep-effect/inventory-import/blob/3a732f3c417933153fbfa8bea461c8c0539a08fa/packages/access/web/src/Session/UsernameDialog.component.tsx):63-83) | loading, failure with retry, form, taken (409), saved | no live availability (closed on the server) |
| Change email | `POST /email-otp/request-email-change`, `POST /email-otp/change-email` | P I | `emailCode` | Avatar menu, "Email address", a dialog, 2 clicks ([ChangeEmail.component.tsx](../../../packages/access/web/src/Session/ChangeEmail.component.tsx):155) | code to the current address, new address, code to the new address, done, alert | no screen on D1 |
| Sign out | `POST /sign-out`, `POST /browser-accounts/remove` | all | none | Avatar menu, last item, 2 clicks, then a dialog when work is unsaved ([SignOutDialog.component.tsx](../../../packages/access/web/src/Session/SignOutDialog.component.tsx)) | confirm, progress, ended alert on the sign-in page | the item signs out every account on the browser; signing out one is in another dialog |
| Session read | `GET /api/v1/identity/session` | all | n/a | The gate ([SignedIn.component.tsx](../../../apps/inventory/src/web/Shell/SignedIn.component.tsx):52-180) | skeleton, failure with retry, sign-in page, no organization, ready, stale page | none |

### The organization

| Capability | Endpoints | Served | Flag | Screen and path | States drawn | States lacking |
| --- | --- | --- | --- | --- | --- | --- |
| Switch organization | `POST /organization/set-active` | all | none | The picker in the sidebar header, 2 clicks ([AppSidebar.component.tsx](../../../apps/inventory/src/web/Shell/AppSidebar.component.tsx):75-95) | list, switching | no create, rename or leave there |
| People: list, add, role, remove | `GET /api/v1/people/`, `POST /api/v1/people/`, `POST /api/v1/people/:memberId/role`, `DELETE /api/v1/people/:memberId` ([Access.contract.ts](../../../packages/access/contract/src/Access.contract.ts):120-243) | all | none | Sidebar, "People", 1 click ([PeoplePage.screen.tsx](../../../packages/access/web/src/People/PeoplePage.screen.tsx):74-138) | skeleton, failure with retry, table, add dialog, remove with a question | no invitation: "They sign up first. Then add them here by the email they used." |
| Teams | `GET` and `POST /api/v1/people/teams`, `POST` and `DELETE /api/v1/people/teams/:teamId`, team members | all | none | Below the People table, admins only, scroll ([Groups.component.tsx](../../../packages/access/web/src/People/Groups.component.tsx):172-179) | list, create, delete, add and remove a member, failure | nothing while loading (`onInitial: () => null`, :173); delete has no confirmation; no rename control although `renameNamedTeam` exists ([Groups.atoms.ts](../../../packages/access/web/src/People/Groups.atoms.ts):163) |
| Defined roles and grants | `GET` and `POST /api/v1/people/roles`, `GET` and `POST /api/v1/people/roles/grants`, `DELETE /api/v1/people/roles/grants/:memberId` | all | none | Below Teams, same page | define, permission toggles, list, grant, revoke | no loading or failure state; no delete or edit of a role; toggles read "Take away ac read" (seen on screen, :254) |
| Activity | `GET /api/v1/activity/` | all | none | Sidebar, "Activity", 1 click ([AuditEvents.component.tsx](../../../packages/access/web/src/AuditEvents/AuditEvents.component.tsx)) | table, empty "Nothing has happened yet." | the page file in the app was not read |

### Machines asking for access

| Capability | Endpoints | Served | Flag | Screen and path | States drawn | States lacking |
| --- | --- | --- | --- | --- | --- | --- |
| Approve a device | `GET /device?user_code=`, `GET /oauth2/public-client`, `POST /device/approve`, `POST /device/deny` ([Device.atoms.ts](../../../packages/access/web/src/Device/Device.atoms.ts):107-155) | D I | none | The address `/device`. No link in the interface ([App.component.tsx](../../../apps/inventory/src/web/Shell/App.component.tsx):82-92) | skeleton, enter code, pending with approve and deny, saved sentence, failure line | no list of approved devices; no way back to the app from the card |
| Allow an OAuth client | `GET /oauth2/public-client`, `POST /oauth2/consent` ([Consent.atoms.ts](../../../packages/access/web/src/Consent/Consent.atoms.ts):58-83) | D I | none | The address `/consent`, reached by the authorize redirect only | client line, allow, deny, "This address does not name a client." (seen on screen) | says "You can revoke it later." ([Consent.screen.tsx](../../../packages/access/web/src/Consent/Consent.screen.tsx):59) and no screen revokes |

## Capabilities with a server and no screen

Checked with one case-insensitive grep per row over `packages/access/web/src`, `apps/inventory/src/web`,
`packages/catalog/web/src` and the driver's browser client. Each row below had **0 matching lines** in browser
code. The only hits were in the driver's server file (`BetterAuth.service.ts`, `BetterAuth.schema.ts`). The
"local" column is the answer of the local D1 dev server to a read as the signed-in test admin, or the path's
presence in its own OpenAPI document (107 paths).

| Capability | Endpoints | Served | Local answer | Grep pattern, 0 lines |
| --- | --- | --- | --- | --- |
| List my sessions | `GET /list-sessions` | D P I ([TrialSignIn.route.ts](../../../packages/access/host/src/TrialSignIn.route.ts):107) | 200, 2 sessions | `list-sessions\|listSessions` |
| End one session, all, or all others | `POST /revoke-session`, `/revoke-sessions`, `/revoke-other-sessions` | D; P I for the first two (:108-109) | listed | `revoke-session\|revokeSession\|revokeOtherSessions` |
| Change password while signed in | `POST /change-password` | D P I (:110) | listed | `change-password\|changePassword` |
| Linked accounts | `GET /list-accounts`, `POST /unlink-account`, `POST /link-social` | D only | 200, 1 account | `list-accounts\|unlink-account\|link-social` |
| API keys, organization and personal | `POST /api-key/create`, `GET /api-key/list`, `GET /api-key/get`, `POST /api-key/update`, `POST /api-key/delete` | D P I (:119) | 200 | `api-key\|apiKey` |
| Read items with a key | `GET /api/keys/organizations/:organizationId/items` | all | not sent | same |
| Connected apps (consents) | `GET /oauth2/get-consents`, `POST /oauth2/update-consent`, `POST /oauth2/delete-consent`, `POST /oauth2/revoke` | D I | 200, empty | `oauth2/consents\|get-consent\|delete-consent\|oauth2/revoke` |
| OAuth clients | `POST /oauth2/create-client`, `GET /oauth2/get-clients`, `POST /oauth2/update-client`, `/delete-client`, `/client/rotate-secret`, `POST /oauth2/register` | D I | listed | `oauth2/create-client\|oauth2/register\|oauth2/client` |
| SSO connections and domain verification | `/sso/register` and the rest of `/sso/*` | P I | 404 on D1 | `sso/register\|sso/providers\|verify-domain\|registerSSO` |
| SCIM tokens | SCIM routes | P I | not sent | `scim` |
| Agent grants | `/agent/*`, `/capability/*`, `/host/*`, `GET /.well-known/agent-configuration` | I | 404 on D1 | `agent-configuration\|/agent/\|/capability/\|/host/` |
| Operator: ban, unban, end sessions, impersonate, stop | `POST /admin/ban-user`, `/unban-user`, `/revoke-user-session`, `/revoke-user-sessions`, `/impersonate-user`, `/stop-impersonating` ([Operators.config.ts](../../../packages/access/host/src/Operators.config.ts):225-313) | D P I | listed | `impersonat\|ban-user\|revoke-user-session` |
| Billing | `POST /subscription/upgrade`, `/cancel`, `/restore`, `GET /subscription/list`, `/billing-portal` ([OrganizationBilling.config.ts](../../../packages/access/host/src/OrganizationBilling.config.ts):178-182) | where Stripe keys are set; I for upgrade and list | 404 locally | `subscription\|billing\|stripe` |
| Rename an organization | `POST /organization/update` | D P I | listed | `organization/update\|updateOrganization` |
| Edit or delete a defined role | `POST /organization/update-role`, `/delete-role` | D P I (Better Auth only, no `PeopleApi` endpoint) | listed | `update-role\|delete-role\|updateRole\|deleteRole` |
| Rename a team | `POST /api/v1/people/teams/:teamId` | all | n/a | the atom exists, no component uses it |
| Active team, my teams | `POST /organization/set-active-team`, `GET /organization/list-user-teams` | D P I | listed | `set-active-team\|list-user-teams` |
| MCP endpoint | `POST /mcp`, `/.well-known/oauth-authorization-server` | D I | 200 | none needed, a machine route |

An operator who impersonates gets a session marked `impersonatorName`
([AuthOptions.config.ts](../../../packages/access/host/src/AuthOptions.config.ts):634). No banner reads it and no
button stops it. The one operator screen is the authenticator reset, nested in the Authenticator dialog and shown
only when the answer says `canReview`
([RecoveryHistory.component.tsx](../../../packages/access/web/src/Session/RecoveryHistory.component.tsx):167).

The driver's browser client offers none of these either. Its interface is sign-in, username, codes, email change,
sign-up, sign-out, create and set the organization, social, SSO sign-in, One Tap and passkeys
([BetterAuthClient.service.ts](../../../packages/drivers/better-auth/src/BetterAuthClient.service.ts):136-201,
:403-456).

### In the local OpenAPI document, with no screen, behaviour not checked

`GET /account-info`, `POST /get-access-token`, `POST /refresh-token`, `POST /update-session`, `POST /verify-password`,
`POST /send-verification-email`, `GET /verify-email`, `POST /request-password-reset`, `POST /reset-password`,
`GET /reset-password/{token}`, `POST /change-email`, `POST /delete-user`, `GET /delete-user/callback`. The last five
are Better Auth's link-based flows. The D1 construction has no mail sender ([docs/auth.md](../../../docs/auth.md):232),
and `user.deleteUser` is configured nowhere in `packages/access/host/src` (grep `deleteUser`, 0 lines). None was
called.

### Closed on the server, so a screen needs a decision first

| Capability | What is closed | Evidence |
| --- | --- | --- |
| Change my name or picture | `/update-user` answers 404 | [AuthOptions.config.ts](../../../packages/access/host/src/AuthOptions.config.ts):601-606 |
| Invitations | `/organization/invite-member`, accept, reject, cancel | `closedMemberPaths`, :504 |
| Member writes through Better Auth | update role, remove, leave (the `PeopleApi` does them) | :504 |
| Leave an organization | `/organization/leave`, and no `PeopleApi` endpoint for it | :504 |
| Delete an organization | `/organization/delete` | :606 |
| Delete my account | `user.deleteUser` not configured | grep, 0 lines |
| Turn the authenticator off, new recovery codes, reading the QR address again after enrolment (corrected by [report 09](09-claims-checked.md): a QR code at enrolment needs no reopened route, because the answer of `/two-factor/enable` already carries the address, read at [Authenticator.component.tsx](../../../packages/access/web/src/Session/Authenticator.component.tsx):95) | `/two-factor/disable`, `/two-factor/generate-backup-codes`, `/two-factor/get-totp-uri` | [Authenticator.config.ts](../../../packages/access/host/src/Authenticator.config.ts):184-191 |
| Rename a passkey | `/passkey/update-passkey` | [Passkey.config.ts](../../../packages/access/host/src/Passkey.config.ts):28-30 |
| Is this username free | `/is-username-available` | [Username.config.ts](../../../packages/access/host/src/Username.config.ts):143-146 |
| Operator: set role, set password, create, remove or update a user | six admin paths | [Operators.config.ts](../../../packages/access/host/src/Operators.config.ts):49-56 |
| Sign-up and organization creation on PostgreSQL stages | closed in the trial | [TrialSignIn.route.ts](../../../packages/access/host/src/TrialSignIn.route.ts):155, :293 |

## Places a person has to know a URL

| Address | What it is | Why it needs knowing |
| --- | --- | --- |
| `/device`, `/device?user_code=…` | approve a device | no link in the sidebar, the menu or any page; the device prints the address ([DeviceGrant.config.ts](../../../packages/access/host/src/DeviceGrant.config.ts):32) |
| `/consent?client_id=…` | allow an OAuth client | reached by the authorize redirect; opened bare it reads "This address does not name a client." with Allow still lit (seen on screen) |
| `/?verify=authenticator` | the second sign-in step | set by the client's redirect ([browserClient.ts](../../../packages/drivers/better-auth/src/internal/browserClient.ts):47); a reload after the pending cookie ends shows the form with no way to tell |
| `/?error=…` | a social sign-in that failed | the sentence is read from the query ([SocialSignIn.atoms.ts](../../../packages/access/web/src/SignIn/SocialSignIn.atoms.ts):42-46) |
| `/api/v1/docs` | the API reference | dev only, no link ([docs/auth.md](../../../docs/auth.md):79-87) |
| `/api/auth/open-api/generate-schema` | Better Auth's own reference | dev and integration only |
| `/.well-known/oauth-authorization-server`, `/.well-known/agent-configuration`, `POST /mcp` | what an MCP client or agent is pointed at | nothing in the interface shows these addresses to copy |
| `/api/keys/organizations/:organizationId/items` | read items with an API key | no screen makes a key or shows the address or the organization's id |
| `/account`, `/settings` | nothing | both draw the Import page (seen on screen). No account route exists ([Pages.data.ts](../../../apps/inventory/src/web/Shell/Pages.data.ts):34-40) |

## Dialogs stacked in a menu that would be a page

Seen on screen, local dev, signed in as the test admin. The avatar menu lists, top to bottom: the name and email;
Theme (Light, Dark, System); Language (English, Español, Español (México), en-XA); "Sign in as a test account" (4);
"Accounts on this browser"; "Sign in on another browser"; "Sign-in username"; "Sign out of all accounts on this
browser". That is 15 items locally. On a PostgreSQL stage four more appear and the four test accounts go, so the
count is 15 there too (corrected by [report 09](09-claims-checked.md): test accounts are offered only where
`TEST_ACCOUNTS` is on and the stage has no test password of its own,
[Auth.config.ts](../../../packages/access/host/src/Auth.config.ts):168,
[SessionIdentity.adapter.ts](../../../packages/access/host/src/SessionIdentity.adapter.ts):128-132). The four are "Authenticator app", "Passkeys", "Verify
email", "Email address" ([AppSidebar.component.tsx](../../../apps/inventory/src/web/Shell/AppSidebar.component.tsx)
:291-308). The button's own label ends "Theme and sign out" (:353). It names two of the groups in the menu.

| Stack | Where | Why a page fits |
| --- | --- | --- |
| Seven account dialogs: Authenticator, Passkeys, Accounts on this browser, Sign in on another browser, Sign-in username, Verify email, Email address | all mounted by `UserMenuDialogs` (:321-333) | each is a section of one account or security page; none can be linked to, bookmarked or reached by Back |
| Operator recovery | inside the Authenticator dialog, under the account activity | an operator tool hidden in a member's own setting |
| A whole sign-in page | inside the "Accounts on this browser" dialog ([BrowserAccounts.component.tsx](../../../packages/access/web/src/Session/BrowserAccounts.component.tsx):74) | a screen inside a dialog, with its own sub-views and links |
| Teams, defined roles, grants | three panels under the People table ([PeoplePage.screen.tsx](../../../packages/access/web/src/People/PeoplePage.screen.tsx):138) | an organization settings area appended to a list page; reached by scrolling |
| Authenticator settings for an account with no organization | a button under the "found an organization" card ([SignedIn.component.tsx](../../../apps/inventory/src/web/Shell/SignedIn.component.tsx):101-109) | the only setting such an account can reach; the rest are behind the sidebar it does not have |
| Theme and language | radios in the same menu | preferences, mixed with security settings and sign out |

## Code-level faults

| Fault | Where | Detail |
| --- | --- | --- |
| Large component | [SignInForms.component.tsx](../../../packages/access/web/src/SignIn/SignInForms.component.tsx), 583 lines | sign-in, sign-up, the switch between them, preload and twelve props drilled into `CredentialFormSection` (:243, :548) |
| Large component | [Groups.component.tsx](../../../packages/access/web/src/People/Groups.component.tsx), 412 lines | teams, role definition, permission toggles, grants in one file |
| Large form module | [SignIn.form.ts](../../../packages/access/web/src/SignIn/SignIn.form.ts), 506 lines | not read in detail |
| React-shaped logic | `useSignUpForms` (:433) and `useCredentialForms` (:458) in SignInForms | two sign-up forms are both built every render "since hooks run every render" (:432), then one is picked |
| Dead branches | `AccountField` (:101-104) and `putCredential` (:350-362) in SignInForms | both arms of the `if` are the same line; the branch exists only to narrow a type |
| React hook | [CreateOrganization.screen.tsx](../../../packages/access/web/src/SignIn/CreateOrganization.screen.tsx):37 | `React.useId()`, the only React hook call in the package |
| Duplicated form | [EmailCodeSignInSteps.component.tsx](https://github.com/beep-effect/inventory-import/blob/42adec8bc8286d01da0018d8aa8b7c080837e31d/packages/access/web/src/SignIn/EmailCodeSignInSteps.component.tsx) and [EmailCodeFlow.component.tsx](https://github.com/beep-effect/inventory-import/blob/42adec8bc8286d01da0018d8aa8b7c080837e31d/packages/access/web/src/SignIn/EmailCodeFlow.component.tsx) | two address-then-code forms; the second is driven by words, the first has its own inline words and its own code field (:77-78 against :74-75) |
| Step state as an Option plus booleans | [EmailCodeSignIn.atoms.ts](https://github.com/beep-effect/inventory-import/blob/42adec8bc8286d01da0018d8aa8b7c080837e31d/packages/access/web/src/SignIn/EmailCodeSignIn.atoms.ts):20, [ResetPassword.atoms.ts](https://github.com/beep-effect/inventory-import/blob/42adec8bc8286d01da0018d8aa8b7c080837e31d/packages/access/web/src/SignIn/ResetPassword.atoms.ts):19-26, [VerifyAddress.atoms.ts](../../../packages/access/web/src/SignIn/VerifyAddress.atoms.ts):19-33, [ChangeEmail.atoms.ts](https://github.com/beep-effect/inventory-import/blob/3a732f3c417933153fbfa8bea461c8c0539a08fa/packages/access/web/src/Session/ChangeEmail.atoms.ts):20-41 | four modules, each a destination `Option` and a `done` boolean (four atoms for change email); one tagged union of steps would say it once |
| Four ways to call Better Auth | the driver client ([Auth.browser.ts](../../../packages/access/web/src/Access/Auth.browser.ts)); `json` and `post` in [Authenticator.atoms.ts](../../../packages/access/web/src/Session/Authenticator.atoms.ts):54; `authAnswer` in [AuthAnswer.browser.ts](../../../packages/access/web/src/Session/AuthAnswer.browser.ts); `browserClient` in [AuthRequest.browser.ts](../../../packages/access/web/src/Access/AuthRequest.browser.ts) | paths are built from strings (`"/api/auth/" + input.path`, [BrowserAccounts.atoms.ts](../../../packages/access/web/src/Session/BrowserAccounts.atoms.ts):21); each helper decodes failures its own way |
| Stringly state | [SignIn.atoms.ts](../../../packages/access/web/src/SignIn/SignIn.atoms.ts):53, :60; [OtherSignInMethods.component.tsx](../../../packages/access/web/src/SignIn/OtherSignInMethods.component.tsx):41, :57; [Session.atoms.ts](../../../packages/access/web/src/Session/Session.atoms.ts):364-388; [BrowserAccounts.atoms.ts](../../../packages/access/web/src/Session/BrowserAccounts.atoms.ts):101; `codeAlert("ResetPassword")` ([ResetPassword.screen.tsx](../../../packages/access/web/src/SignIn/ResetPassword.screen.tsx):63) | literals written as strings where the LiteralKit's `.Enum` exists; a bare `"select"` or `"remove"` union |
| Stringly value | [Groups.component.tsx](../../../packages/access/web/src/People/Groups.component.tsx):313 | a grant is a select value of `memberId:roleName`, split again on choose |
| Raw list of resources | [Groups.component.tsx](../../../packages/access/web/src/People/Groups.component.tsx):51 | `["organization", "member", "invitation", "team", "ac"]` typed by hand, shown to the person as "Take away ac read" (:254) |
| Words out of their catalogue | SignInForms (:68-90, :126-236), [Authenticator.component.tsx](../../../packages/access/web/src/Session/Authenticator.component.tsx) (:98-248), [Passkey.component.tsx](../../../packages/access/web/src/Session/Passkey.component.tsx), [BrowserAccounts.component.tsx](../../../packages/access/web/src/Session/BrowserAccounts.component.tsx), [BrowserHandoff.component.tsx](../../../packages/access/web/src/Session/BrowserHandoff.component.tsx), [UsernameDialog.component.tsx](https://github.com/beep-effect/inventory-import/blob/3a732f3c417933153fbfa8bea461c8c0539a08fa/packages/access/web/src/Session/UsernameDialog.component.tsx), [RecoveryHistory.component.tsx](../../../packages/access/web/src/Session/RecoveryHistory.component.tsx), [Consent.screen.tsx](../../../packages/access/web/src/Consent/Consent.screen.tsx), Groups, the shell's menu items | inline English. Only three files are `Book` catalogues (grep `satisfies Book<`): `LastLogin.catalog.ts`, `SocialSignIn.catalog.ts`, `SignOut.catalog.ts`. [AuthWords.data.ts](../../../packages/access/web/src/Access/AuthWords.data.ts) (193 lines) is plain string records. Choosing Español changes none of these (not seen on screen) |
| The same sentence twice | [Consent.screen.tsx](../../../packages/access/web/src/Consent/Consent.screen.tsx):38, [Device.screen.tsx](../../../packages/access/web/src/Device/Device.screen.tsx):35, [Device.data.ts](../../../packages/access/web/src/Device/Device.data.ts):14 | "is asking to read the items of this organization." |
| Rules repeated in markup | [UsernameDialog.component.tsx](https://github.com/beep-effect/inventory-import/blob/3a732f3c417933153fbfa8bea461c8c0539a08fa/packages/access/web/src/Session/UsernameDialog.component.tsx):52-54 | `minLength`, `maxLength` and `pattern` typed again beside the contract's `Username` value; the same for the six-digit code in two files |
| Fixed element ids | [Authenticator.component.tsx](../../../packages/access/web/src/Session/Authenticator.component.tsx):69-71, [Passkey.component.tsx](../../../packages/access/web/src/Session/Passkey.component.tsx):110 | `id="authenticator-confirmation"` on a form used in two places |
| Navigation by `window.location` | [Authenticator.atoms.ts](../../../packages/access/web/src/Session/Authenticator.atoms.ts):266, [Authenticator.component.tsx](../../../packages/access/web/src/Session/Authenticator.component.tsx):250 | a full reload and a raw anchor where the app has a route atom |
| A write with no control | [Groups.atoms.ts](../../../packages/access/web/src/People/Groups.atoms.ts):163 | `renameNamedTeam` is exported and used by no component (grep, 1 line) |
| States not drawn | Groups (:173), Authenticator (:180) | nothing while loading; a failure with no retry |
| Destructive with no question | delete a team, remove a passkey | People's Remove asks ([PeopleTable.component.tsx](../../../packages/access/web/src/People/PeopleTable.component.tsx):27-34); these two do not |

## Documents that no longer match the code

| Document | Says | Code |
| --- | --- | --- |
| [docs/auth.md](../../../docs/auth.md):235 | "No second factor, passkeys or social sign-in" | all three are composed and have screens on the PostgreSQL stages |
| [docs/auth.md](../../../docs/auth.md):232 | "No email" | email codes exist on the PostgreSQL stages |
| [docs/standards/sign-in.md](../../../docs/standards/sign-in.md) | "Email and password for now" | nine ways to sign in are built |

The same line of `docs/auth.md` is still right on one point: there is no list of sessions a person can see and end.

## Pull requests and goals that touch these files

Open pull requests on 2026-12-16 (`gh pr list --state open`, 6) when this report was written. Corrected by
[report 09](09-claims-checked.md): #2049, #2062, #2063 and #2055 merged the same day (17:35 to 18:11 UTC), so `main`
is at `ff9fbfc1fa` and the People line numbers of this report are those of `42adec8bc8`. The open pull request on this surface
is now #2065 (one contract value and one People test).

| Pull request | Branch | Files of this surface |
| --- | --- | --- |
| #2049 | `alchemy-domain-uptake/move-6-people-screen` | 13 files of `packages/access/web/src/People`, 2 of the contract, 4 of the domain, 2 of `apps/inventory/src`, `docs/architecture.md` |
| #2062 | `alchemy-domain-uptake/move-6-only-admin-remove` (built on #2049) | 15 files of `packages/access/web`: `Access.data.ts`, `AddPerson.form.ts`, `People.atoms.ts`, `People.rules.ts`, a new `People.runtime.ts`, `PeopleCells.atoms.ts`, a new `PeopleList.component.tsx`, `PeoplePage.screen.tsx`, `PeopleTable.atoms.ts`, `PeopleTable.component.tsx`, tests |
| #2064 (draft) | `doc-link-sweep/access-verification` | `packages/access/domain` only |
| #2063, #2055, #2053 | manifest enforcement, box driver, knowledge | none |

Which two files of `apps/inventory/src` #2049 and #2062 touch was not checked.

Goals with `status: active` (16). The ones that reach this surface:

| Goal | Reach |
| --- | --- |
| [alchemy-domain-uptake](../../../goals/alchemy-domain-uptake/SPEC.md) | the People screen moves onto the model. Collision on `packages/access/web/src/People/*` until #2049 and #2062 merge |
| [reference-grade](../../../goals/reference-grade/SPEC.md) | its plan counts typed failures in `access/host` and `access/web` and the People table's address state |
| [doc-link-sweep](../../../goals/doc-link-sweep/SPEC.md) | sweeps doc blocks, piloting on the access domain; may reach `access/web` later |
| [person-session](../../../goals/person-session/SPEC.md) | holds "new vendored libraries" until a person's session is recorded (:20-22). Whether a port of better-auth-ui's pieces counts is Benjamin's |

The other twelve (agent-loop, alchemy-off-the-pin, back-pressure, check-relevance, check-selection, ci-plan,
commit-record, knowledge-domain, knowledge-substrate-ports, manifest-enforcement, quality, verification-evidence)
matched no file of this surface in a grep of their plans.

## Seen on screen

Local dev server of this worktree (D1 class), headless browser, 1440 wide, signed in as the test admin of "Example
Works (test)".

- The avatar menu: the 15 items listed above. No "Authenticator app", "Passkeys", "Verify email" or "Email address".
- "Accounts on this browser": the title, "Switch to an account or sign in to another one.", one row marked "Current
  account", "Sign in to another account".
- "Sign in on another browser": a paragraph and "Create handoff code".
- "Sign-in username": one field, a hint, "Save username".
- The organization picker: "Organizations" and two names.
- `/people`: the header "Example Works (test) · 3 people", "Add a person", the table of three, then "Teams" with
  "Create team", then "Defined roles" with "Define role", a toggle reading "Take away ac read", and "Grant a role".
- `/device`: a card, "Approve this device", "Enter the code the device showed.", "Continue" dimmed.
- `/consent`: a card, "Allow access", "This grants one scope. You can revoke it later.", "This address does not name
  a client." in red, with "Deny" and a lit "Allow".
- `/account` and `/settings`: the Import page.
- After "Sign out of all accounts on this browser": "Sign in", "Use your email and password.", "Email or username",
  "Password", "You last signed in with a password on this browser.", "Sign in", "Create an account", "Use a handoff
  code", then the test accounts. No reset-password link.
- "Create an account": "You will be the admin of a new organization.", name, email, password "At least 12
  characters.", organization name.
- Reads as that admin: `GET /api/auth/list-sessions` 200 with 2 rows, `GET /api/auth/list-accounts` 200 with 1,
  `GET /api/auth/api-key/list` 200, `GET /api/auth/oauth2/get-consents` 200 empty. Passkey, authenticator, account
  recovery, admin list-users, subscription and SSO reads: 404.

Screenshots are in the session's scratchpad (`shots/01/`), not in the repository.

## Not checked

- No screen gated by `authenticator`, `passkey`, `emailCode`, `sso` or `widgetSiteKey` was seen on screen: the local
  server sets none of them. Their states above are read from code.
- No PostgreSQL or integration stage was opened. Whether live staging is on PostgreSQL today is not known here.
- No write route was called. What `/delete-user`, `/change-email`, `/request-password-reset` and
  `/send-verification-email` do on D1 is not known.
- Whether the D1 hooks refuse `/change-password`, `/link-social` or `/unlink-account` for an ordinary session was
  not tested by a request.
- Not read in detail: `SignIn/SignIn.form.ts`, `People/AddPerson.form.ts`, `People/PeopleCells.atoms.ts`,
  `People/PeopleTable.atoms.ts`, `People/PeopleTable.data.ts`, `AuditEvents/AuditEvents.data.ts`,
  `Session/values/SessionView.value.ts`, the shell's `Shell.atoms.ts`, `SignOutProgress.browser.ts` and
  `Preload.browser.ts`, and the app's `Activity/ActivityPage.screen.tsx`.
- Spanish was not chosen on screen. That the inline words stay English is read from code.
- Keyboard order, focus return on dialog close, contrast and narrow widths were not measured here.
- The plans of the twelve unrelated active goals were grepped, not read.

## Needs Benjamin

1. One account page with sections, or keep dialogs in the avatar menu.
2. Which no-screen capabilities get a screen first: sessions and change password are served on every stage; API
   keys too; linked accounts on D1 only; operators and connected apps need a place of their own.
3. Whether each capability gets a flag in `SignInFeatures`, so a screen hides what its stage does not serve.
4. Which server-closed capabilities reopen: name and picture, invitations, turning the authenticator off, new
   recovery codes, deleting an account.
5. Whether a forgotten password on a D1 stage needs a path on screen before the stores move.
6. Whether person-session's hold on new machinery covers this port.
