---
type: Research
title: "better-auth-ui for one signed-in person: account, security, keys, sessions and operators"
description: An inventory on 2026-12-16 of every better-auth-ui piece that serves one signed-in person (user button, settings shell, account and security cards, passkeys, two-factor, sessions, multi-session, API keys, delete user, connected applications, agent grants, device approval, activity, theme, billing, admin and impersonation), each matched to what our server opens, to our current screen and to the recorded decisions, with a verdict.
---

# better-auth-ui for one signed-in person: account, security, keys, sessions and operators

Read on 2026-12-16 for the [auth-screens capture](../CAPTURE.md). Nobody wrote app code. Sources:

- better-auth-ui at `~/YeeBois/references/ui-inspiration/better-auth-ui`, HEAD `11c508b`, version 1.7.36
  (`packages/core/package.json:3`), MIT. In this report `auth/` means
  `examples/start-shadcn-example/src/components/auth/`, `core/` means `packages/core/src/`, `lib/` means
  `examples/start-shadcn-example/src/lib/auth/` and `docs/` means `apps/docs/content/topics/ui/`.
- Our repository at the `auth-ui` worktree. Better Auth installed here is 1.7.30
  (`node_modules/better-auth/package.json:3`). ui-sdk installed here is `0.1.0-beta.24`
  (`node_modules/@ui-sdk/react/package.json:3`).
- The live docs at `https://better-auth-ui.com/docs/shadcn/...`, looked at in a headless browser at 1440 and 390 wide,
  light and dark. What was seen is in "What the live demos showed".

"Not checked" means nobody checked it. The frontmatter has no `date` key because the Research frontmatter is closed
to `type`, `title`, `description`, `tags` and `terms`
([DocumentType.schema.ts](../../../packages/tooling/tool/cli/src/commands/Docs/DocumentType.schema.ts), lines 446 to
453); the date is in the description.

## Summary

- **We have no settings page.** Every account setting is a dialog opened from one of seven items in the user menu
  ([AppSidebar.component.tsx](../../../apps/inventory/src/web/Shell/AppSidebar.component.tsx), lines 283 to 310).
  better-auth-ui draws one Settings view with Account and Security tabs, each a column of cards
  (`auth/settings/settings.tsx:66-140`). This is the largest single thing to take.
- **Several server routes a person needs have no screen at all.** Change password, the list of sessions with "end
  this one", the applications a person consented to, and every operator action except the authenticator reset. The
  routes look open on our server (see "What our server opens"); no request was sent to prove it.
- **Several better-auth-ui pieces call routes our server closed on purpose.** Rename and picture (`/update-user`),
  turning two-factor off, new backup codes, renaming a passkey, deleting the account, and most of the Admin plugin.
  Those are "not applicable" until Benjamin reopens the route.
- **Fresh sign-in is a real gap today.** Our sessions last 7 days and our server sets no `freshAge`, so Better
  Auth's default of one day applies. Adding a passkey needs a fresh session. Our screen answers a refusal with "Could
  not add the passkey. Sign in again and retry." and offers no way to do it
  ([Passkey.component.tsx](../../../packages/access/web/src/Session/Passkey.component.tsx), line 112).
  better-auth-ui has one small reusable piece for this (`auth/reauthentication.tsx`, 88 lines).
- **One-time secrets are shown poorly on our side.** Our authenticator screen prints the setup key as plain text
  with no QR code and no copy button, and lists ten recovery codes with no copy, download or print
  ([Authenticator.component.tsx](../../../packages/access/web/src/Session/Authenticator.component.tsx), lines 96 to
  105). better-auth-ui shows a QR code, a copyable key, and copy, download and print for the codes.
- **better-auth-ui has no impersonation banner.** It has one menu item, "Stop impersonating"
  (`auth/admin/stop-impersonating.tsx`, 50 lines). Our server marks an operator's session, but the session the
  browser reads does not carry that mark, so a banner needs a contract change first.
- **Their code is React state hooks and TanStack Query and Form throughout.** Nothing ports by copying. What ports
  is the layout, the state unions, the words and a few pure helpers.

## Where our screens for one signed-in person stand

Every file below is ours. "Reached from" is how a person gets there today.

| Our file | Lines | What it is | Reached from |
| --- | --- | --- | --- |
| [AppSidebar.component.tsx](../../../apps/inventory/src/web/Shell/AppSidebar.component.tsx) | 451 | The organization picker, the pages list and the user menu (`UserMenu`, lines 336 to 388). The menu holds who is signed in, Theme, Language, test accounts, seven settings items and sign out. | Sidebar footer |
| [Authenticator.component.tsx](../../../packages/access/web/src/Session/Authenticator.component.tsx) | 253 | Enrol an authenticator by password or by a fresh email code, show the setup key and ten recovery codes, confirm with a code. Also the second step at sign-in (lines 222 to 252). | Menu item "Authenticator app" |
| [Authenticator.atoms.ts](../../../packages/access/web/src/Session/Authenticator.atoms.ts) | 269 | The atoms and calls for the above and for account recovery. | |
| [RecoveryHistory.component.tsx](../../../packages/access/web/src/Session/RecoveryHistory.component.tsx) | 180 | "Account activity" (authenticator resets only) and, for a named operator, find a member by email and reset their authenticator. | Inside the authenticator dialog |
| [Passkey.component.tsx](../../../packages/access/web/src/Session/Passkey.component.tsx) | 146 | List passkeys, remove one, add one with a required name. Also the "Sign in with a passkey" button. | Menu item "Passkeys" |
| [Passkey.atoms.ts](../../../packages/access/web/src/Session/Passkey.atoms.ts) | 47 | List, add, remove, one set per member. | |
| [BrowserAccounts.component.tsx](../../../packages/access/web/src/Session/BrowserAccounts.component.tsx) | 137 | The accounts signed in on this browser: switch to one, sign one out, sign in to another. | Menu item "Accounts on this browser" |
| [BrowserAccounts.atoms.ts](../../../packages/access/web/src/Session/BrowserAccounts.atoms.ts) | 157 | Calls our own `/api/auth/browser-accounts/*` routes (lines 21, 81, 138). | |
| [ContinueAsAccount.component.tsx](../../../packages/access/web/src/Session/ContinueAsAccount.component.tsx) | 51 | "Still signed in on this browser": continue as a remaining account. | Sign-in page |
| [BrowserHandoff.component.tsx](../../../packages/access/web/src/Session/BrowserHandoff.component.tsx) | 117 | Create a one-use handoff code, shown in a read-only box; redeem one at sign-in. | Menu item "Sign in on another browser" |
| [UsernameDialog.component.tsx](https://github.com/beep-effect/inventory-import/blob/3a732f3c417933153fbfa8bea461c8c0539a08fa/packages/access/web/src/Session/UsernameDialog.component.tsx) | 116 | Claim or change the sign-in username. | Menu item "Sign-in username" |
| [ChangeEmail.component.tsx](../../../packages/access/web/src/Session/ChangeEmail.component.tsx) | 167 | Change the address by a code to the current address, then a code to the new one. | Menu item "Email address" |
| [ChangeEmail.atoms.ts](https://github.com/beep-effect/inventory-import/blob/3a732f3c417933153fbfa8bea461c8c0539a08fa/packages/access/web/src/Session/ChangeEmail.atoms.ts) | 97 | The step atoms and calls. | |
| [SignOutDialog.component.tsx](../../../packages/access/web/src/Session/SignOutDialog.component.tsx) | 71 | Asks whether to discard unsaved work before signing out. | Menu item "Sign out of all accounts on this browser" |
| [Device.screen.tsx](../../../packages/access/web/src/Device/Device.screen.tsx) | 93 | Approve or deny a device code. | `/device` |
| [DeviceActions.component.tsx](../../../packages/access/web/src/Device/DeviceActions.component.tsx) | 46 | Continue, Deny, Approve. | |
| [Consent.screen.tsx](../../../packages/access/web/src/Consent/Consent.screen.tsx) | 81 | Grant or refuse an OAuth client. | `/consent` |
| [AuditEvents.component.tsx](../../../packages/access/web/src/AuditEvents/AuditEvents.component.tsx) | 40 | The organization's activity table. | Activity page |

There is no settings route. The pages are Import, Items, Activity, People and Model calls
([Pages.data.ts](../../../apps/inventory/src/web/Shell/Pages.data.ts)).

## What our server opens and closes for one person

Read from the host configuration and from the installed Better Auth. No request was sent, so "open" below means
"not in a closed list", not "answered 200".

| Route | State on our server | Evidence |
| --- | --- | --- |
| `/update-user` (name, picture) | Closed, on purpose | [AuthOptions.config.ts](../../../packages/access/host/src/AuthOptions.config.ts), lines 601 to 606 |
| `/change-password` | Open. Refused while an operator is signed in as the person | [Operators.config.ts](../../../packages/access/host/src/Operators.config.ts), lines 387 to 393 |
| `/change-email` with a code to the current address | Open | [AuthOptions.config.ts](../../../packages/access/host/src/AuthOptions.config.ts), line 1018 |
| `/delete-user` | Not turned on (no `deleteUser` option in `packages/access/host/src`) | grep, 2026-12-16 |
| `/list-sessions`, `/revoke-session`, `/revoke-other-sessions`, `/revoke-sessions` | Open (core routes, not in a closed list). `/list-sessions` needs a fresh session | `node_modules/better-auth/dist/api/routes/session.mjs:350-353` |
| `/list-accounts`, `/link-social`, `/unlink-account` | Open. Account linking is on. `/unlink-account` needs a fresh session | [SocialSignIn.config.ts](../../../packages/access/host/src/SocialSignIn.config.ts), line 86; `node_modules/better-auth/dist/api/routes/account.mjs:274-277` |
| Session length and freshness | 7 days, renewed daily, no cookie cache, no `freshAge` set, so one day by default | [AuthOptions.config.ts](../../../packages/access/host/src/AuthOptions.config.ts), lines 427, 428, 623 to 630; `node_modules/better-auth/dist/api/routes/session.mjs:340-343` |
| Passkey register | Open, needs a session and a fresh one | [Passkey.config.ts](../../../packages/access/host/src/Passkey.config.ts), line 23; `node_modules/@better-auth/passkey/dist/index.mjs:172` |
| `/passkey/update-passkey` (rename) | Closed | [Passkey.config.ts](../../../packages/access/host/src/Passkey.config.ts), line 30 |
| `/two-factor/enable`, `/two-factor/verify-totp` | Open. Passwordless accounts allowed, ten encrypted backup codes | [Authenticator.config.ts](../../../packages/access/host/src/Authenticator.config.ts), lines 172 to 174 |
| `/two-factor/disable`, `/two-factor/generate-backup-codes`, `/two-factor/get-totp-uri`, `/two-factor/send-otp`, `/two-factor/verify-otp` | Closed | [Authenticator.config.ts](../../../packages/access/host/src/Authenticator.config.ts), lines 186 to 192 |
| Accounts on this browser | Our own routes `/browser-accounts/list`, `remember`, `select`, `remaining`, `continue`, `remove` | [browserAccounts.ts](../../../packages/access/host/src/internal/browserAccounts.ts), lines 142 to 203 |
| API keys | Composed, personal and organization kinds. Whether `/api-key/list`, `create`, `update`, `delete` are all open: not checked | [OrganizationKeys.config.ts](../../../packages/access/host/src/OrganizationKeys.config.ts), lines 64 to 78; [KeyRules.config.ts](../../../packages/access/host/src/KeyRules.config.ts), lines 219 to 239 |
| OAuth consent | Composed, consent page `/consent`. Whether the consent list and delete routes are open: not checked | [McpIssuer.config.ts](../../../packages/access/host/src/McpIssuer.config.ts), lines 78 to 79 |
| Operator routes | Only ban, unban, revoke one session, revoke all sessions, impersonate, stop impersonating. Closed: set role, set password, create, remove, update, has-permission. There is no list-users route | [Operators.config.ts](../../../packages/access/host/src/Operators.config.ts), lines 49 to 56 and 364 to 371 |
| Impersonation mark | A session carries `impersonatedBy` and `impersonatorName`, for at most one hour | [Operators.config.ts](../../../packages/access/host/src/Operators.config.ts), lines 41, 220, 328; [AuthOptions.config.ts](../../../packages/access/host/src/AuthOptions.config.ts), lines 633 to 635 |
| Impersonation mark in the browser | The kernel lookup has `impersonator`. The session contract the browser reads has no such field | [SessionLookup.port.ts](../../../packages/kernel/src/SessionLookup.port.ts), lines 78 to 80; `grep -i "operator\|impersonat" packages/access/contract/src/Session/SessionState.read.ts` prints nothing |

## Inventory: every better-auth-ui file in scope

Line counts are `wc -l` on 2026-12-16. All paths are under `auth/` unless they start with `core/`, `lib/` or
`packages/`.

| Piece | Files (lines) |
| --- | --- |
| User button | `user/user-button.tsx` (258) |
| User view | `user/user-view.tsx` (84) |
| User avatar | `user/user-avatar.tsx` (86) |
| Settings shell | `settings/settings.tsx` (142), `packages/react/src/lib/settings-tab.ts`, `packages/react/src/lib/auth-plugin.ts` (slots at lines 134 to 205) |
| Account tab | `settings/account/account-settings.tsx` (60) |
| User profile | `settings/account/user-profile.tsx` (183) |
| Avatar upload | `settings/account/change-avatar.tsx` (151), `core/config/avatar-config.ts` (41), `core/lib/utils.ts` (273; `resizeAvatar` line 40, `fileToAvatarDataUrl` line 184) |
| Change email | `settings/account/change-email.tsx` (122), `email-otp/change-email-otp.tsx` (292), `core/mutations/change-email-mutation.ts` (43), `core/plugins/email-otp/request-email-change-otp-mutation.ts` (35), `core/plugins/email-otp/change-email-otp-mutation.ts` (35) |
| Security tab | `settings/security/security-settings.tsx` (38) |
| Change password | `settings/security/change-password.tsx` (529), `password-strength-meter.tsx` (80), `core/lib/password-strength.ts` (111), `core/mutations/change-password-mutation.ts` (39) |
| Linked accounts | `settings/security/linked-accounts.tsx` (118), `settings/security/linked-account.tsx` (201), `core/mutations/link-social-mutation.ts` (39), `core/mutations/unlink-account-mutation.ts` (50) |
| Active sessions | `settings/security/active-sessions.tsx` (100), `settings/security/active-session.tsx` (124), `settings/security/session-actions.tsx` (126), `core/mutations/revoke-session-mutation.ts` (44), `revoke-other-sessions-mutation.ts` (41), `revoke-sessions-mutation.ts` (41) |
| Sign in again | `reauthentication.tsx` (88), `core/lib/auth-query-retry.ts` (190; lines 18 to 44), `core/lib/auth-redirect.ts` (180; lines 3 and 58 to 76) |
| Passkeys | `passkey/passkeys.tsx` (76), `passkey.tsx` (90), `add-passkey-dialog.tsx` (158), `delete-passkey-dialog.tsx` (102), `rename-passkey-dialog.tsx` (96), `passkeys-empty.tsx` (42), `passkey-skeleton.tsx` (18), `core/plugins/passkey/` (13 files, 27-line word list) |
| Two-factor management | `two-factor/two-factor-settings.tsx` (150), `enable-two-factor-dialog.tsx` (398), `backup-codes.tsx` (105), `disable-two-factor-dialog.tsx` (129), `regenerate-backup-codes-dialog.tsx` (164), `lib/use-two-factor-password.ts` (33), `core/lib/qr-code.ts` (57), `core/lib/backup-codes.ts` (24), `core/lib/text-file.ts` (94), `packages/react/src/hooks/use-copy-to-clipboard.ts` (64) |
| Multi-session | `multi-session/manage-accounts.tsx` (74), `manage-account.tsx` (129), `switch-account-submenu.tsx` (48), `switch-account-submenu-content.tsx` (63), `switch-account-submenu-item.tsx` (48), `core/plugins/multi-session/` (10 files) |
| API keys | `api-key/api-keys.tsx` (254), `api-key.tsx` (131), `create-api-key-dialog.tsx` (285), `new-api-key-dialog.tsx` (122), `edit-api-key-dialog.tsx` (111), `delete-api-key-dialog.tsx` (107), `api-keys-empty.tsx` (45), `api-key-skeleton.tsx` (19), `organization-api-keys.tsx` (87), `server-table-state.ts` (73), `core/plugins/api-key/` (14 files; `api-key-expiration.ts` 79) |
| Delete user | `delete-user/danger-zone.tsx` (32), `delete-user/delete-account.tsx` (254), `core/mutations/delete-user-mutation.ts` (40) |
| Connected applications | `oauth-provider/authorized-applications.tsx` (66), `authorized-application.tsx` (158), `remove-authorization-dialog.tsx` (110), `authorized-applications-empty.tsx` (31), `authorized-application-skeleton.tsx` (23), `core/plugins/oauth-provider/oauth-consents.ts` (85), `list-oauth-consents-query.ts` (129), `public-oauth-client-query.ts` (152), `oauth-scope-metadata.ts` (139) |
| Agent grants | `agent-auth/agent-authorizations.tsx` (183), `agent-auth/agent-approval.tsx` (341), `core/plugins/agent-auth/agent-auth-adapter.ts` (316) |
| Device approval | `device-authorization/device-authorization.tsx` (554), `core/plugins/device-authorization/` (8 files) |
| Activity (Dash) | `dash/activity.tsx` (550), `core/plugins/dash/dash-audit-log.ts` (104), `dash-audit-logs-query.ts` (189), `dash-localization.ts` (77) |
| Theme | `theme/appearance.tsx` (126), `theme/theme-toggle-item.tsx` (114), `lib/theme-plugin-base.ts` (91) |
| Billing | `billing/billing-settings.tsx` (515), `core/plugins/billing/billing-adapter.ts` (132), `vendor-adapters.ts` (845, not read) |
| Admin users | `admin/admin-users.tsx` (1988), `admin/admin.tsx` (84), `admin/admin-table.ts` (25), `core/plugins/admin/admin-mutations.ts` (284), `admin-queries.ts` (169), `admin-plugin.ts` (117) |
| Stop impersonating | `admin/stop-impersonating.tsx` (50), `core/plugins/admin/stop-impersonating-mutation.ts` (43), `core/plugins/admin/admin-plugin.ts:63-90` (`isImpersonatingSession`) |
| Sign out | `sign-out.tsx` (46) |

Which plugin puts which piece where (`lib/*-plugin.ts`): two-factor, passkeys, API keys, delete user, connected
applications and agent grants are `securityCards`; theme and multi-session are `accountCards` and `userMenuItems`;
admin adds `StopImpersonating` to `userMenuItems`; Dash and billing add `settingsTabs`
(`lib/two-factor-plugin.ts:14`, `lib/passkey-plugin.ts:15`, `lib/api-key-plugin.ts:17`,
`lib/delete-user-plugin.ts:13`, `lib/oauth-provider-plugin.ts:43`, `lib/agent-auth-plugin.ts:17`,
`lib/theme-plugin.ts:13-14`, `lib/multi-session-plugin.ts:14-15`, `lib/admin-plugin.ts:13`, `lib/dash-plugin.ts:51`,
`lib/billing-plugin.ts:30`).

## Each piece

Each table reads: what it draws, its states, the Better Auth call and plugin, how it handles a stale session, how it
shows a one-time secret, accessibility, the words, an idea worth taking, and its faults.

### User button, user view, user avatar

| Aspect | Finding |
| --- | --- |
| Draws | A ghost button with avatar, name, email and an up-down chevron, or the avatar alone (`size="icon"`). The menu: the person, extra links, Settings, plugin items (switch account, theme, stop impersonating), a separator, Sign Out. Signed out: Sign In and Sign Up (`user/user-button.tsx:143-257`). |
| States | Session pending shows skeletons (`user/user-view.tsx:50-62`, `user/user-avatar.tsx:48-50`). Switching account keeps the trigger in its pending look (`user/user-button.tsx:161-163`). |
| Calls | `getSession`. Core, no plugin. |
| Stale session | None. |
| Accessibility | Icon-only trigger has `aria-label` "Account" (`user/user-button.tsx:146`). The person heads the menu as a group label (`:186-190`). The image `alt` is the name (`user/user-avatar.tsx:71-75`). |
| Words | "Account", "Settings", "Sign Out", "Sign In", "Sign Up" (`core/lib/localization.ts`, auth and settings blocks). |
| Idea | One Settings link in place of a list of dialogs. `links` with `visibility` of authenticated, unauthenticated or always (`:31-51`). A guard that drops the separator when nothing follows it (`:138-141`). |
| Faults | Initials are the first two letters of the name, so John Doe is "JO" (`user/user-avatar.tsx:54-60`; seen in the docs demo). Title-case "Sign Out" beside sentence-case "Sign out everywhere". |

### Settings shell, Account tab, Security tab

| Aspect | Finding |
| --- | --- |
| Draws | A tab list (Account with a person icon, Security with a shield, then plugin tabs) over the tab's column of cards. Each card has a small heading above it, a body and a footer strip holding one small button (`settings/settings.tsx:66-140`, seen at 1440 and 390). |
| States | The tab comes from the URL path. A click navigates (`settings/settings.tsx:73-99`). An unknown path throws an error naming the valid ones (`:54-64`). Signed out redirects (`useAuthenticate`, `:33`). |
| Calls | None of its own. |
| Composition | Account: profile, change email, then plugin cards (`settings/account/account-settings.tsx:45-58`). Security: change password, linked accounts, active sessions, then plugin cards (`settings/security/security-settings.tsx:25-36`). |
| Accessibility | `TabsList` has `aria-label` "Settings" (`settings/settings.tsx:72`). Panels take `tabIndex={-1}` (`:121`). |
| Idea | A settings page whose tab is an address, so a link can open Security directly and a refresh keeps the tab. |
| Faults | An unknown path throws in render. Tabs act as navigation but are drawn as tabs, so the back button moves between them (not seen on screen; read from the code). |

### User profile and avatar upload

| Aspect | Finding |
| --- | --- |
| Draws | Avatar with a "Change avatar" menu (Upload avatar, Delete avatar), a Name field, extra configured fields, and "Save changes" (`settings/account/user-profile.tsx:76-181`, `settings/account/change-avatar.tsx:95-150`). |
| States | Before the session loads, each input is an invisible input inside a skeleton, so the card keeps its height (`user-profile.tsx:108-126`). Uploading and deleting disable both controls and show a spinner (`change-avatar.tsx:35`, `:123`). |
| Calls | `updateUser({ name })`, `updateUser({ image })`. Core. The file is resized to 256 px, then uploaded by an app callback or stored as a data URL (`change-avatar.tsx:46-49`, `core/config/avatar-config.ts`). |
| Accessibility | A hidden file input clicked from a button (`change-avatar.tsx:99-116`). The avatar itself is a second button with no label of its own. |
| Words | "User profile", "Avatar", "Change avatar", "Upload avatar", "Delete avatar", "Save changes", "Profile updated successfully". |
| Faults | Errors go to `console.error` and a toast (`change-avatar.tsx:59-62`). Delete updates the user first, then deletes the stored file, so a failed delete leaves an orphan (`:67-93`). |

### Change email

| Aspect | Finding |
| --- | --- |
| Draws | Link variant: one Email box prefilled with the current address and "Update email" (`settings/account/change-email.tsx:53-121`). Code variant: the same card that steps through three screens (`email-otp/change-email-otp.tsx`). |
| States | Code variant uses a reducer over the step `"email"`, `"currentCode"`, `"newCode"` (`change-email-otp.tsx:25-62`). |
| Calls | `changeEmail({ newEmail, callbackURL })`, or `emailOtp.requestEmailChange` then `emailOtp.changeEmail`. Core plus the email OTP plugin. The plugin swaps the card through `cardOverrides.account.changeEmail` (`lib/email-otp-plugin.ts:42`). |
| Words | "Change email", "Update email", "Check your email to confirm the change". |
| Faults | The box starts equal to the current address and the button is enabled, so pressing it at once sends a change to the same address (`change-email.tsx:49-51`, `:109-115`). |

### Change password

| Aspect | Finding |
| --- | --- |
| Draws | Current password, New password with a strength meter, optional Confirm password, "Update password". Each box has its own show or hide eye (`settings/security/change-password.tsx:256-528`). An account with no password sees "Set password" with one button that sends a reset link or code (`:81-200`). |
| States | Accounts loading, no credential account, form, submitting, compromised password (a field error that clears on the next keystroke, `:217-221`, `:380`). |
| Calls | `listAccounts`, `changePassword({ currentPassword, newPassword, revokeOtherSessions: true })` (`:245-249`), `requestPasswordReset` or `emailOtp.requestPasswordReset`. Core. |
| Stale session | None. `/change-password` uses the sensitive-session check, not the fresh one (`node_modules/better-auth/dist/api/routes/update-user.mjs:77-95`). |
| Accessibility | The eye has `aria-label` and `title` "Show password" or "Hide password" (`:308-317`). `autoComplete` is `current-password` and `new-password`. `aria-invalid` on each box. |
| Words | "Change password", "Current password", "Enter your current password", "New password", "Update password", "Password changed successfully", "Set password", "You don't have a password yet. Request a password reset email to set one up." |
| Idea | The "no password yet" branch. It fits our passwordless members. |
| Faults | It ends every other session and never says so. 529 lines with three near-identical field blocks. |

### Linked accounts

| Aspect | Finding |
| --- | --- |
| Draws | One row per linked provider (icon, provider name, the account's login or email, "Unlink") and one per provider not yet linked ("Link your Google account", "Link") (`settings/security/linked-accounts.tsx:57-103`, `linked-account.tsx:112-180`). |
| States | Loading rows are skeletons. Unlink is disabled when it is the last way in, with the reason in `title` (`linked-accounts.tsx:45-46`, `linked-account.tsx:141-146`). |
| Calls | `listAccounts`, `accountInfo`, `linkSocial`, `unlinkAccount`. Core. |
| Stale session | On `SESSION_NOT_FRESH` the row opens a dialog with the sign-in-again action (`linked-account.tsx:108-110`, `:182-198`). |
| Words | "Linked accounts", "Link", "Link your {{provider}} account", "Unlink {{provider}}", "Account unlinked", "Link another sign-in method before unlinking this account." |
| Faults | The reason a button is disabled lives only in `title`, which a keyboard user cannot reach on a disabled button. |

### Active sessions

| Aspect | Finding |
| --- | --- |
| Draws | A row per session: a monitor or phone icon, "Chrome, macOS", a "Current session" badge or "2 days ago", and "Sign Out" or "Revoke". A footer with "Sign out other devices" and a red "Sign out everywhere" (`settings/security/active-sessions.tsx:48-85`, `active-session.tsx:75-122`, `session-actions.tsx:49-125`). |
| States | Loading skeleton, error line, needs a fresh sign-in, list. One confirm dialog serves both footer buttons through a `"other"` or `"all"` action (`session-actions.tsx:25-47`). |
| Calls | `listSessions`, `revokeSession`, `revokeOtherSessions`, `revokeSessions`. Core. User agents parsed with the `bowser` package (`active-session.tsx:69-73`). |
| Stale session | `listSessions` refusing as not fresh replaces the card body with the sign-in-again block (`active-sessions.tsx:56-57`). |
| Accessibility | Row buttons have `aria-label` "Sign Out" or "Revoke session" (`active-session.tsx:109-113`). The confirm is an alert dialog whose focus starts on Cancel (seen in the demo). |
| Words | "Active sessions", "Current session", "Revoke", "Session revoked successfully", "Sign out other devices", "This signs you out on every device except this one.", "Sign out everywhere", "This signs you out on this device and every other device." |
| Faults | The sort passes a one-argument comparator (`active-sessions.tsx:44-46`). "Unknown Browser" is hard-coded English (`active-session.tsx:82`). The time is when the session began, not when it was last used, and never updates (`:91`). No place or IP, so two Chrome on Windows rows cannot be told apart. |

### Sign in again (reauthentication)

| Aspect | Finding |
| --- | --- |
| Draws | A title "Sign in again", a line "Please sign in again to verify it's you before continuing." and one button (`reauthentication.tsx:48-69`). A notice with the same words for the sign-in page (`:72-87`). |
| Flow | Signs out, then goes to sign-in with `?reauthenticate=true&redirectTo=<this page>` (`reauthentication.tsx:36-46`, `core/lib/auth-redirect.ts:58-71`). |
| Detection | One predicate over the error code: `SESSION_NOT_FRESH` or `SESSION_EXPIRED`, on the error or nested in it (`core/lib/auth-query-retry.ts:18-44`). |
| Used by | Active sessions, unlink, add passkey, delete account. |
| Faults | Signing out to prove who you are drops unsaved work and, for us, every account on the browser. The docs say the sessions card shows an inline password prompt (`docs/components/security-settings.mdx:7`); the shadcn source does not, it redirects. |

### Passkeys

| Aspect | Finding |
| --- | --- |
| Draws | A heading with "Add passkey" on its right. Rows: fingerprint icon, name or "Passkey", the date added, "Rename passkey", "Delete" (`passkey/passkeys.tsx:31-74`, `passkey.tsx:36-88`). An empty state with an icon, "No passkeys", a line and the same button (`passkeys-empty.tsx`). |
| States | Loading skeleton, empty, list. Add dialog: form, pending, error under the name box, or the sign-in-again block (`add-passkey-dialog.tsx:79-96`). |
| Calls | `passkey.listUserPasskeys`, `addPasskey({ name?, authenticatorAttachment? })`, `deletePasskey`, `updatePasskey`. Passkey plugin. |
| Stale session | Yes, in the add dialog (`add-passkey-dialog.tsx:79-96`). |
| Accessibility | Delete has `aria-label` "Delete passkey {{name}}" (`passkey.tsx:67-70`). The delete confirm repeats the name in a disabled read-only box (`delete-passkey-dialog.tsx:74-78`). Focus lands in the Name box when the add dialog opens (seen). |
| Words | "Passkeys", "Add passkey", "Create a passkey to securely access your account.", "No passkeys", "Rename passkey", "Delete passkey", "This action cannot be undone. You will need to add this passkey again before you can use it to sign in." |
| Faults | The name is optional, so a person can end with three rows all called "Passkey". The rename dialog shows no error (`rename-passkey-dialog.tsx:33-37`). |

### Two-factor management

| Aspect | Finding |
| --- | --- |
| Draws | Off: an empty-state card with a shield, "Two-factor authentication is off", a line and "Enable two-factor". On: a line saying it is on, "Regenerate backup codes", and a red "Disable two-factor" in the heading (`two-factor/two-factor-settings.tsx:54-148`). |
| Enrol steps | `"password"`, `"verify"`, `"backupCodes"` (`enable-two-factor-dialog.tsx:45`). Password (skipped for an account with no password), then a QR code with the setup key in a copyable box and a six-slot code box that submits when full, then the codes with "Done" (`:216-364`). |
| Calls | `twoFactor.enable`, `twoFactor.verifyTotp`, `twoFactor.disable`, `twoFactor.generateBackupCodes`, `listAccounts`. Two-factor plugin. |
| One-time secrets | The QR is an inline SVG built from the TOTP URI by `uqr`, black on white in any theme, `aria-hidden`, with the setup key as the text alternative (`:293-345`, `core/lib/qr-code.ts`). Backup codes are a two-column monospace grid with Copy to clipboard, "Download .txt" and "Print" (`backup-codes.tsx:45-103`). The text carries "Backup codes for {{website}}" and the warning (`core/lib/backup-codes.ts:13-24`). Print uses a hidden frame holding only the text (`core/lib/text-file.ts:42-94`). Codes live in component state only (`docs/plugins/two-factor.mdx:527`). |
| Password rule | Ask for the password unless the account has none; while the account list loads, assume it is needed (`lib/use-two-factor-password.ts:15-33`). |
| Accessibility | The copy button's label turns to "Setup key copied" (`:331-336`). The method tabs have a label (`:229`). The code box has a visible label. |
| Words | `core/plugins/two-factor/two-factor-localization.ts` (92 lines): "Scan this with your authenticator app", "Can't scan? Enter this setup key instead", "Save these somewhere safe. Each code works once if you lose your authenticator.", "New backup codes generated. The old ones no longer work.", "Done". |
| Faults | The enrol dialog is a plain dialog, so Escape or an outside click on the codes step closes it and the codes are gone (`:174-187`; not seen, the docs have no demo). The backup codes arrive at the enable call, before the code is verified (`:127-129`). |

### Multi-session

| Aspect | Finding |
| --- | --- |
| Draws | A "Switch Account" submenu in the user menu: the current account with a tick, the others, then "Add Account" (`multi-session/switch-account-submenu-content.tsx:33-61`; seen at 1440 and 390). A "Manage accounts" card: the active account with "Sign Out", each other with a three-dot menu holding "Switch Account" and "Sign Out" (`manage-account.tsx:66-127`). |
| Calls | `multiSession.listDeviceSessions`, `setActive`, `revoke`. Multi-session plugin. |
| States | Switching puts the trigger in its pending look. After a switch the page scrolls to the top (`manage-account.tsx:53-55`). |
| Words | "Switch Account", "Add Account", "Manage accounts". |
| Faults | The three-dot trigger has no accessible name (`manage-account.tsx:91-99`). |

### API keys

| Aspect | Finding |
| --- | --- |
| Draws | A heading with "Create API key", a sort select (Newest, Oldest, Name A to Z, Name Z to A), then rows: key icon, name, the first characters followed by sixteen stars, Created, Expires or "Never expires", "Enabled · Requests: 0", "Last request: Never requested", "Edit API key", "Delete" (`api-key/api-keys.tsx:146-252`, `api-key.tsx:44-128`; seen). Previous and Next appear only when there is more than one page (`api-keys.tsx:220-243`). |
| Create | Name (optional), Configuration when more than one, Expiration from a list of day counts or Never (`create-api-key-dialog.tsx:145-253`). |
| One-time secret | On success the create dialog closes and a second dialog opens: "New API key", "This is the only time you'll see this API key. Copy and store it somewhere safe.", the key in a read-only monospace box with a copy button, and one button "I've saved my key". No close cross (`new-api-key-dialog.tsx:66-120`; seen). The key is held in component state and cleared on close (`create-api-key-dialog.tsx:118-125`). |
| Permissions | The organization card asks `hasPermission` for read, create, update and delete of `apiKey` and hides what is not allowed (`organization-api-keys.tsx:45-86`). The docs say permissions, quotas and rate limits belong on the server, not in this dialog (`docs/plugins/api-key.mdx:508`). |
| Revoke | A confirm with the masked key in a disabled box and "This action cannot be undone. Any service using this API key will stop working immediately." (`delete-api-key-dialog.tsx:54-105`). |
| Calls | `apiKey.list`, `create`, `update`, `delete`. API key plugin. |
| Accessibility | Focus lands in the Name box, then in the key box of the reveal dialog (seen). The copy button's label turns to "Copied to clipboard". |
| Faults | Escape closes the reveal dialog and the key is lost (seen in the docs demo: pressed Escape, the dialog closed). The key box is one line and scrolls, so the whole key is never visible at once. The list shows usage numbers nobody asked for and no "who made this". |

### Delete user (danger zone)

| Aspect | Finding |
| --- | --- |
| Draws | A "Danger zone" heading over a card: "Delete account", "Permanently remove your account and all associated data. This cannot be undone.", a red button (`delete-user/danger-zone.tsx`, `delete-account.tsx:111-133`). The confirm is an alert dialog with a warning icon, a Password box with an eye when the account has a password, a red "Delete account" and Cancel (seen at 1440 and 390; at 390 the buttons stack with the red one first). |
| States | Confirm, pending (the dialog cannot be closed, `:103-105`), server error line, or the sign-in-again block (`:135-145`). With email verification on, success is a toast "Check your email to confirm account deletion." |
| Calls | `deleteUser({ password? })`, `listAccounts`. Core route, turned on by a server option. |
| Stale session | Yes. Without a password the server asks for a fresh session (`node_modules/better-auth/dist/api/routes/update-user.mjs:345-348`). |
| Idea | The shape of a destructive confirm: the consequence in the description, the proof of identity in the dialog, not closable while pending. |

### Connected applications (OAuth consents)

| Aspect | Finding |
| --- | --- |
| Draws | A row per client: logo or initials, name, website link, "Last authorized" with a date, "Remove authorization", and a collapsible "Permissions (3)" listing each scope's label and description (`oauth-provider/authorized-application.tsx:53-156`). Empty: "No connected applications", "Applications you authorize will show up here." |
| Calls | `oauth2.getConsents`, `oauth2.publicClient`, `oauth2.deleteConsent`. OAuth provider plugin. Consents are grouped by client; each row loads its own client so one slow client does not block the card (`docs/plugins/oauth-provider.mdx:607`). |
| Words | The docs warn: removing a consent does not end tokens already issued, so "Do not tell users that this action revokes existing tokens." (`docs/plugins/oauth-provider.mdx:620`). |
| Accessibility | The logo is loaded with `referrerPolicy="no-referrer"` and the URLs are sanitized (`authorized-application.tsx:50-51`, `:62`). |
| Faults | Removing deletes consent ids one by one in a loop and swallows the error, so a failure half way leaves some behind without a word (`remove-authorization-dialog.tsx:53-70`). No docs demo, not seen. |

### Agent grants

| Aspect | Finding |
| --- | --- |
| Draws | A card per agent: name, host, a "Delegated agent" or "Autonomous agent" badge, then each capability with its description, a status badge (Active, Pending, Denied, Revoked) and a revoke cross on active ones (`agent-auth/agent-authorizations.tsx:49-129`). One confirm dialog, "Revoke capability?", names the capability (`:131-180`). |
| Approval page | Reads `agent_id`, `approval_id` and `code` from the address, lists the requested capabilities as ticked checkboxes with reason, limits and "Passkey required" or "Recent sign-in", then "Deny" and "Allow selected" (`agent-auth/agent-approval.tsx`, 341 lines; `docs/plugins/agent-auth.mdx:216`). |
| Calls | Through an adapter (`core/plugins/agent-auth/agent-auth-adapter.ts`), so the screens do not depend on Better Auth's response shapes. |
| Faults | No docs demo, not seen. |

### Device approval

| Aspect | Finding |
| --- | --- |
| Draws | Step one: "Device Authorization", "Enter the code displayed on your device.", eight slots in two groups of four with a dash, "Continue" (seen at 390). Step two: "Approve Device", "A device is requesting access to your account.", "Signed in as" with the name, the code in large type, Deny and Approve (`device-authorization/device-authorization.tsx:448-512`). Step three: "Device Approved" or "Device Denied" with "Return to application". |
| States | A reducer over `"code"`, `"approval"`, `"approved"`, `"denied"` (`:54-103`). A `user_code` in the address is read and checked on load (`:155-165`). Signed out goes to sign-in and comes back (`:213`). |
| Calls | `device({ user_code })`, `device.approve`, `device.deny`. Device authorization plugin. |
| Accessibility | The code box has `aria-invalid` and `aria-describedby` to its error (`:377-378`). |
| Faults | It never says which application or device is asking, only "A device". |

### Activity (Dash)

| Aspect | Finding |
| --- | --- |
| Draws | A card: title, a badge "Your activity" or "Organization-wide", an event-type select, an identifier search, then rows of icon, event label, relative time with the absolute time in `title`, and a detail line (`dash/activity.tsx:186-221`, `:322-480`). |
| Calls | `dash.getAuditLogs`, `dash.getAllAuditLogs`. Better Auth's hosted Dash service. |
| Words | Thirty-nine event labels such as "Signed in", "Password changed", "Session revoked", "User impersonated" (`core/plugins/dash/dash-localization.ts`). The empty state says "No retained activity matches this view." and the docs note it does not claim nothing happened (`docs/plugins/dash.mdx:205`). IP addresses are hidden unless turned on (`:202`). |
| Faults | No docs demo, not seen. |

### Theme and appearance

| Aspect | Finding |
| --- | --- |
| Draws | In the user menu: a "Theme" row holding three small icon tabs for system, light and dark (seen). In the Account tab: an "Appearance" card with three large radio cards, each with a miniature preview (`theme/appearance.tsx:46-124`; seen in dark at 1440). |
| Accessibility | Each icon tab has an `aria-label`. Up and down arrows inside the tabs move to the next menu item, by a hand-written key handler that queries the DOM (`theme/theme-toggle-item.tsx:13-39`). |
| Faults | The key handler depends on Radix data attributes. The radio group is disabled until mounted, to dodge a hydration mismatch (`appearance.tsx:40-44`). |

### Billing

| Aspect | Finding |
| --- | --- |
| Draws | A Subscription card (status badge, "Renews on" or "Ends on", "Manage billing", Cancel or Restore), a Usage card with meters, a Plans grid with a month or year select and "Choose plan" or "Current plan", and a seats editor (`billing/billing-settings.tsx:202-479`). One confirm dialog serves cancel and restore (`:57`, `:447-475`). |
| Calls | Through a vendor-neutral adapter (`core/plugins/billing/billing-adapter.ts`). User and organization variants (`:481-515`). |
| Faults | No docs demo, not seen. `vendor-adapters.ts` (845 lines) was not read. |

### Admin users, and impersonation

| Aspect | Finding |
| --- | --- |
| Draws | A users table: search by email or name with contains, starts with or ends with; a status filter; columns Name, Role, Status, Created; a page range and Previous and Next (`admin/admin-users.tsx:316-610`). A row opens an inspector dialog with Overview and Sessions tabs: profile and role form, account information with a copyable user id, Security with "Set password", and a Danger zone with Ban or Unban and Delete (`:1265-1810`). A three-dot menu holds "Impersonate user" (`:1288-1311`). |
| Dangerous actions | One alert dialog for `"ban"`, `"delete"`, `"impersonate"`, `"revokeAll"` (`:132`). Its title is the action and its description is the person's email. Ban adds a reason and a duration in days. The confirm is disabled when the target is yourself (`:1826-1890`). |
| Permissions | Each action asks `admin.hasPermission` first and is disabled without it (`:976-1050`, `docs/plugins/admin.mdx:294-297`). |
| Calls | `admin.listUsers`, `getUser`, `createUser`, `updateUser`, `setRole`, `setUserPassword`, `banUser`, `unbanUser`, `removeUser`, `impersonateUser`, `stopImpersonating`, `listUserSessions`, `revokeUserSession`, `revokeUserSessions`. Admin plugin. |
| Impersonation | After impersonating, the app may navigate to a configured address (`:1228-1232`). The only sign that a session is impersonated is a "Stop impersonating" item in the user menu, shown when `session.session.impersonatedBy` is set (`admin/stop-impersonating.tsx:29-48`, `docs/plugins/admin.mdx:423`). There is no banner anywhere in the repository. |
| Faults | One file of 1988 lines. No docs demo, not seen. Nothing on screen tells an impersonating operator whose account they are in unless they open the menu. |

## Verdicts

"Take the design" means port the layout, states and words to our standards. "Take one detail" names the detail.
"Already ours" means our screen does it. "Not applicable" gives the reason.

| Piece | What our server composes | Our file today | Decision that binds | Verdict |
| --- | --- | --- | --- | --- |
| User button | Session | `UserMenu` in [AppSidebar.component.tsx](../../../apps/inventory/src/web/Shell/AppSidebar.component.tsx), lines 336 to 388 | [Sign out all accounts on this browser](../../../decisions/2026-12-05-sign-out-all-accounts-on-this-browser.md) | Take one detail: one "Settings" item replaces the seven dialog items; keep our theme, language and sign-out words |
| User view | Session | `UserMenuWho`, same file, lines 258 to 277 | None | Already ours. Take one detail: make it a shared piece with a skeleton, and reuse it in account and session rows |
| User avatar | No picture stored | Same file, lines 264 to 268 (initials from the `Initials` schema) | `/update-user` is closed | Already ours for initials, and ours are better. Picture: not applicable while the route is closed |
| Settings shell | Nothing to compose | None. Seven menu dialogs | None | Take the design: one settings page, Account and Security tabs, the tab in the address |
| Account tab | | None | None | Take the design |
| User profile (name) | `/update-user` closed | None | [Members claim their own sign-in usernames](../../../decisions/2026-12-05-members-claim-their-own-sign-in-usernames.md) keeps the general profile update closed | Not applicable for editing the name. Take one detail: a read-only identity card (name, address, verified or not) with the username form inside it |
| Avatar upload | `/update-user` closed, no picture storage | None | Same | Not applicable. If reopened, ui-sdk has `image-cropper` and `file-input` |
| Change email | Change by code to the current address | [ChangeEmail.component.tsx](../../../packages/access/web/src/Session/ChangeEmail.component.tsx) | [Email codes serve verified accounts only](../../../decisions/2026-12-04-email-codes-serve-verified-accounts-only.md) | Already ours. Take one detail: one step union in place of three atoms (`currentCodeAsked`, `nextAddress`, `changeEmailDone`), and draw it as a card in the Account tab |
| Sign-in username | Username plugin | [UsernameDialog.component.tsx](https://github.com/beep-effect/inventory-import/blob/3a732f3c417933153fbfa8bea461c8c0539a08fa/packages/access/web/src/Session/UsernameDialog.component.tsx) | [Members can change their username](../../../decisions/2026-12-05-members-can-change-their-username.md) | Already ours. better-auth-ui has only a field at sign-up and profile. Move ours into the Account tab |
| Security tab | | None | None | Take the design |
| Change password | `/change-password` open, 12 to 128 characters, breached-password check | None | [Only a verified account resets its password by code](../../../decisions/2026-12-05-only-a-verified-account-resets-its-password-by-code.md) for the "no password yet" branch | Take the design. Say that other sessions end. Say the operator sentence when the server refuses an impersonated session |
| Linked accounts | Google and Microsoft, linking on | None | [Google and Microsoft open a verified account only](../../../decisions/2026-12-05-google-and-microsoft-open-a-verified-account-only.md) | Take the design, after Benjamin decides whether a member may unlink (see Open questions) |
| Active sessions | Core session routes open | None | [A handoff starts an independent browser session](../../../decisions/2026-12-05-a-handoff-starts-an-independent-browser-session.md); [A device code lives thirty minutes](../../../decisions/2026-12-05-a-device-code-lives-thirty-minutes.md) | Take the design. Today a handed-off browser or an approved device cannot be ended from any screen |
| Sign in again | No `freshAge`, so one day | None. A sentence at [Passkey.component.tsx](../../../packages/access/web/src/Session/Passkey.component.tsx), line 112 | [Sign out all accounts on this browser](../../../decisions/2026-12-05-sign-out-all-accounts-on-this-browser.md) | Take the design of the block and the one predicate. Do not take the sign-out step as is: ours ends every account on the browser and asks about unsaved work |
| Passkey list, add, delete | Passkey plugin, a name required by our form | [Passkey.component.tsx](../../../packages/access/web/src/Session/Passkey.component.tsx) | None | Take the design: rows with the date added, an empty state, a confirm before remove, the sign-in-again branch. Ours removes at one click with no confirm (lines 75 to 86) |
| Passkey rename | `/passkey/update-passkey` closed | None | None recorded | Not applicable while closed |
| Two-factor enrol | Enable and verify open, passwordless by a fresh email code | [Authenticator.component.tsx](../../../packages/access/web/src/Session/Authenticator.component.tsx) | [Passwordless members confirm enrollment by email](../../../decisions/2026-12-05-passwordless-members-confirm-enrollment-by-email.md); [A lost second factor is recovery codes, then an operator](../../../decisions/2026-12-05-a-lost-second-factor-is-recovery-codes-then-an-operator.md) | Take the design: QR code, copyable setup key, codes with copy, download and print, a last step the person must acknowledge. Keep our word "recovery codes" |
| Two-factor off, new codes | Both routes closed | One sentence, line 183 | The same decision says the factor "stays each person's own choice" and names no way to turn it off | Not applicable until Benjamin decides (see Open questions) |
| Second step at sign-in | | `AuthenticatorSignIn`, lines 222 to 252 | [Signing out clears authenticator trust on this browser](../../../decisions/2026-12-05-signing-out-clears-authenticator-trust-on-this-browser.md) | Out of this report; see the sign-in report |
| Multi-session | Our own browser-accounts routes | [BrowserAccounts.component.tsx](../../../packages/access/web/src/Session/BrowserAccounts.component.tsx), [ContinueAsAccount.component.tsx](../../../packages/access/web/src/Session/ContinueAsAccount.component.tsx) | [A browser offers continue as the account still signed in](../../../decisions/2026-12-05-a-browser-offers-continue-as-the-account-still-signed-in.md) | Already ours. Take one detail: a switch submenu in the user menu (one click in place of menu, dialog, button), and the card's row shape |
| Handoff code | Our own routes | [BrowserHandoff.component.tsx](../../../packages/access/web/src/Session/BrowserHandoff.component.tsx) | [A member can hand off a session to another Inventory browser](../../../decisions/2026-12-05-a-member-can-hand-off-a-session-to-another-inventory-browser.md) | Already ours; better-auth-ui has no such piece. Take one detail from the API key reveal: a copy button and the lifetime beside the code |
| API keys | Personal and organization keys, 1 to 365 days or no expiry, viewer or editor ceiling | None | [Keys have no screen yet](../../../decisions/2026-12-05-keys-have-no-screen-yet.md); [A key lasts up to a year](../../../decisions/2026-12-05-a-key-lasts-up-to-a-year.md); [A key's ceiling is stored, and writes wait](../../../decisions/2026-12-05-a-keys-ceiling-is-stored-and-writes-wait.md); [A machine credential is the organization's or a person's](../../../decisions/2026-12-05-a-machine-credential-is-the-organizations-or-a-persons.md) | Not applicable today: the recorded answer is no screen. If Benjamin reverses it, take the design (list, create, reveal once, revoke), add the ceiling and the owner, and fix the Escape fault |
| Delete account | Not turned on; operator removal closed | None | [Operators are a named list and may sign in as a person](../../../decisions/2026-12-05-operators-are-a-named-list-and-may-sign-in-as-a-person.md) leaves deletion out | Not applicable. Take one detail: the confirm's shape for our other destructive acts |
| Connected applications | OAuth provider and consent | Only the grant page, [Consent.screen.tsx](../../../packages/access/web/src/Consent/Consent.screen.tsx) | [An organization admin registers an MCP client through the API](../../../decisions/2026-12-05-an-organization-admin-registers-an-mcp-client-through-the-api.md) | Take the design, with their warning about tokens. Whether our consent list route is open: not checked |
| Agent grants | Agent Auth with one capability, `list_items` ([AgentAuth.config.ts](../../../packages/access/host/src/AgentAuth.config.ts), lines 271 to 298) | None | [A machine credential is the organization's or a person's](../../../decisions/2026-12-05-a-machine-credential-is-the-organizations-or-a-persons.md) | Take the design of the grants card. How a person approves an agent on our server today: not checked |
| Device approval | Device grant | [Device.screen.tsx](../../../packages/access/web/src/Device/Device.screen.tsx) | [A device code lives thirty minutes](../../../decisions/2026-12-05-a-device-code-lives-thirty-minutes.md) | Already ours, and ours names who is asking and for what (line 35). Take one detail: the grouped code slots, a "Signed in as" line, and a final state with a way back |
| Activity (Dash) | Dash is not composed | [AuditEvents.component.tsx](../../../packages/access/web/src/AuditEvents/AuditEvents.component.tsx) and the account activity in [RecoveryHistory.component.tsx](../../../packages/access/web/src/Session/RecoveryHistory.component.tsx) | [Recovery activity is private to the account](../../../decisions/2026-12-05-recovery-activity-is-private-to-the-account.md) | Not applicable (no Dash). Take one detail: relative time with the exact time beside it, and an empty state that does not claim nothing happened |
| Theme | None needed | `AccountPreferences`, [AppSidebar.component.tsx](../../../apps/inventory/src/web/Shell/AppSidebar.component.tsx), lines 145 to 197 | None | Already ours. Take one detail: the compact three-icon control in the menu row (ui-sdk `segmented-control`), and an Appearance card with Language beside it in the Account tab |
| Billing | Stripe wired, no plans | None | [The billing page comes with the plans](../../../decisions/2026-12-05-the-billing-page-comes-with-the-plans.md); [No billing plans are named yet](../../../decisions/2026-12-05-no-billing-plans-are-named-yet.md); [The organization subscribes and no feature is gated](../../../decisions/2026-12-05-the-organization-subscribes-and-no-feature-is-gated.md) | Not applicable now. It is an organization page for admins, not one person's |
| Admin users table, create, role, password, delete | Closed routes, no list route | None | [Operators are a named list and may sign in as a person](../../../decisions/2026-12-05-operators-are-a-named-list-and-may-sign-in-as-a-person.md) | Not applicable |
| Operator acts on one account (ban, unban, end sessions, sign in as) | Open to named operators, each recorded in Activity | None. Only the authenticator reset in [RecoveryHistory.component.tsx](../../../packages/access/web/src/Session/RecoveryHistory.component.tsx), lines 95 to 131 | Same; [A different operator approves operator recovery](../../../decisions/2026-12-05-a-different-operator-approves-operator-recovery.md); [An operator changes no membership even as an organization's admin](../../../decisions/2026-12-05-an-operator-changes-no-membership-even-as-an-organizations-admin.md) | Take one detail: the one confirm dialog over a union of dangerous acts, with the target named and self disabled. Find the account by email as our recovery review does. Where this lives is Benjamin's (see Open questions) |
| Impersonation banner | The mark is stored; the browser contract lacks it | None | The same decision: "That session is marked", at most an hour | Take one detail: the "Stop" item. The banner is ours to design; better-auth-ui has none |
| Sign out | | [SignOutDialog.component.tsx](../../../packages/access/web/src/Session/SignOutDialog.component.tsx) | [Sign out asks whether to discard unsaved work](../../../decisions/2026-12-03-sign-out-asks-whether-to-discard-unsaved-work.md) | Already ours, and ours does more |

## Ideas that cut across pieces

| Idea | Where it is | How it meets our standards |
| --- | --- | --- |
| A row list in a card | `Item`, `ItemMedia`, `ItemTitle`, `ItemSeparator` in every list card | Our kit has `item.tsx`, `empty.tsx`, `skeleton.tsx`, `badge.tsx` under `packages/foundation/ui-system/ui/src/components` |
| Heading with one action on its right, empty state repeats the action | `passkey/passkeys.tsx:33-48`, `passkey/passkeys-empty.tsx` | Meets "one filled primary button per surface" only if the empty state's button is the outline one |
| Steps as a string union | `enable-two-factor-dialog.tsx:45`, `change-email-otp.tsx:25`, `device-authorization.tsx:54`, `session-actions.tsx:25`, `admin-users.tsx:132` | Each becomes a tagged union in one atom, matched exhaustively. Their `useState` and `useReducer` do not port |
| One confirm dialog for a family of acts | `session-actions.tsx:76-122`, `admin-users.tsx:1826-1890` | An `Option` of the pending act in an atom; our `AlertDialog` already returns a value on close ([SignOutDialog.component.tsx](../../../packages/access/web/src/Session/SignOutDialog.component.tsx), lines 50 to 55) |
| Cards chosen by what the site offers | `plugins.flatMap(plugin.securityCards)` (`settings/security/security-settings.tsx:30-35`) | We already gate by `SignInFeatures` (`offersOf`, [AppSidebar.component.tsx](../../../apps/inventory/src/web/Shell/AppSidebar.component.tsx), lines 251 to 255). A fixed list of sections, each with its condition, replaces their plugin registry |
| Copy with feedback | `packages/react/src/hooks/use-copy-to-clipboard.ts` (64 lines of refs and effects) | One atom function that writes the clipboard and one that holds "copied" for two seconds. We have no copy helper in `packages/access/web` today (grep `clipboard`) |
| Save and print a text | `core/lib/text-file.ts` | Browser-only helpers; they would sit in a `*.browser.ts`. We already have [SaveFile.browser.ts](../../../packages/foundation/ui-system/ui/src/SaveFile.browser.ts) for the download half |
| QR from a URI | `core/lib/qr-code.ts` with `uqr` | A pure function to an SVG path. `uqr` is not a dependency of ours (grep of every `package.json`) |
| A secret that never enters view state | `examples/effectcn-example/src/components/auth/personal-api-keys/create-and-reveal.ts:25-27` says the issued key is kept out of the view, message and command so "a rendered replay has no copy of an issued key" | Ours already wraps secrets in `Redacted`; the same care applies to atoms that devtools can read |
| Show or hide a password | Hand-built from an input group and an eye button in each form | ui-sdk ships `password-input` (`node_modules/@ui-sdk/react/docs/components/password-input.md`); our kit has no wrapper for it yet |
| A masked preview in the confirm | `delete-api-key-dialog.tsx:74-80`, `delete-passkey-dialog.tsx:74-78` | The thing being destroyed is named inside the dialog. Plain text would do; their disabled input is odd |

There is also an Effect variant of every piece in this report under `examples/effectcn-example/src/components/auth/`
(for example `settings/security/active-sessions.ts`, 452 lines, and `security-two-factor/dialog.ts`, 559 lines). It is
built on `effect/ui` from Effect 4.2.0, not on React, so it does not port to our React and atom stack either. Only
one of its files was read here; [report 06](06-better-auth-ui-in-effect.md) covers it.

## Kit parts each design needs

Our kit folder is `packages/foundation/ui-system/ui/src/components`. "Missing" means ui-sdk ships it
(`node_modules/@ui-sdk/react/dist`) and our kit has no wrapper. [Report 07](07-the-kit-for-auth.md) is the full account of
the kit; this table lists only what the pieces above need.

| Need | Have | Missing |
| --- | --- | --- |
| Settings tabs | `tabs.tsx` | |
| Cards and rows | `card.tsx`, `item.tsx`, `separator.tsx`, `empty.tsx`, `skeleton.tsx`, `badge.tsx`, `spinner.tsx` | |
| Dialogs and confirms | `dialog.tsx`, `alert-dialog.tsx` | |
| Menus | `menu.tsx` (with radio items and groups) | A submenu was not looked for |
| Code entry | `otp-input.tsx`, `input-group.tsx` | |
| Password boxes | `input.tsx` | `password-input` |
| Password strength | `progress.tsx` | `meter` |
| Theme control | `radio.tsx`, `toggle.tsx` | `segmented-control` |
| Picture | `avatar.tsx`, `file-upload.tsx` | `image-cropper`, `file-input` |
| Lists with paging | `pagination.tsx`, `select.tsx`, `ListTable` | |
| QR code, clipboard, print | | Not in ui-sdk; ours to write |

## What the live demos showed

Looked at on 2026-12-16 with the headless helper. Each demo is one preview box on a docs page, drawn with mock data.
Screenshots are in the session's scratch folder and are not kept; this table is the record.

| Docs page (under `https://better-auth-ui.com/docs/shadcn/`) | Demo | Seen at | What it showed |
| --- | --- | --- | --- |
| `components/user/user-button` | User button, icon, with links | 1440 and 390, light and dark | Trigger with avatar, name, address, chevron. Clicked it: a menu with the person, Settings, Sign Out |
| `components/user/user-view`, `user-avatar` | View, avatar | All four | Captured, not opened |
| `components/settings/settings` | Whole settings view | 1440 dark opened | Tabs "Account" and "Security". Cards "User profile" (Avatar, "Change avatar", Name, "Save changes") and "Change email" (Email, "Update email"). Clicked "Change avatar": a menu "Upload avatar", "Delete avatar" |
| `components/settings/security/security-settings` | Security tab | 1440 light, 390 dark opened | "Change password" with two boxes and eyes; "Linked accounts" with GitHub linked ("Unlink") and GitHub and Google unlinked ("Link"); "Active sessions" with "Chrome, macOS" and a "Current session" badge, "Safari, iOS", "2 Days Ago", "Revoke"; footer "Sign out other devices" and red "Sign out everywhere". At 390 the footer buttons stack and nothing overflows. Clicked "Sign out everywhere": an alert dialog, focus on Cancel |
| `plugins/passkey` | Passkeys card, passkey sign-in | 390 light opened | One row "Passkey", a date, "Rename passkey", "Delete"; at 390 the buttons drop under the text. Clicked "Add passkey": dialog "Add passkey", a Name box with focus, Cancel, "Add passkey" |
| `plugins/multi-session` | Switch submenu, manage accounts | 1440 light, 390 dark opened | Menu with "Switch Account"; the submenu lists the current account with a tick, "John Doe" with initials "JO", and "Add Account". At 390 the submenu opens below and the address is cut with an ellipsis. Card "Manage accounts": the active row has "Sign Out", the other a three-dot button |
| `plugins/api-key` | API keys card | 1440 light opened | Two rows as described above. Clicked "Create API key": Name, Expiration "30 days", Cancel, "Create API key". Submitted: dialog "New API key" with the warning, a 49-character key in a read-only box with focus, a copy icon, "I've saved my key". Pressed Escape: the dialog closed |
| `plugins/delete-user` | Danger zone | 1440 light, 390 dark opened | Clicked "Delete account": alert dialog with a warning icon, a Password box with focus and an eye, red "Delete account", Cancel |
| `plugins/device-authorization` | Code entry | 390 light opened | Card with eight slots in two groups and a disabled "Continue" |
| `plugins/theme` | Menu item, appearance | 1440 light and dark opened | Menu row "Theme" with three icon tabs; card with System, Light, Dark radio cards and previews |
| `plugins/two-factor`, `oauth-provider`, `agent-auth`, `dash`, `billing`, `admin` | None | | The shadcn docs page has no preview box. These pieces were read from source and not seen on screen |

The live demo site, `https://demo.better-auth-ui.com`, is the HeroUI example and asks for a sign-in. Nobody signed
in.

## Faults in better-auth-ui to avoid

| Fault | Where |
| --- | --- |
| Escape closes the one-time key dialog and the key is lost | `api-key/new-api-key-dialog.tsx:52-68`; seen in the demo |
| The two-factor dialog can be closed on the backup-codes step with no warning | `two-factor/enable-two-factor-dialog.tsx:174-187`; read, not seen |
| "Sign in again" signs the person out first | `reauthentication.tsx:36-46` |
| The docs describe an inline password prompt the shadcn source does not have | `docs/components/security-settings.mdx:7` against `settings/security/active-sessions.tsx:56-57` |
| Initials are the first two letters of the name | `user/user-avatar.tsx:54-60` |
| A sort comparator that takes one argument | `settings/security/active-sessions.tsx:44-46` |
| Hard-coded English "Unknown Browser" | `settings/security/active-session.tsx:82` |
| The session's time is its start, shown as if it were its last use | `settings/security/active-session.tsx:91` |
| A disabled button explains itself only by `title` | `settings/security/linked-account.tsx:141-146` |
| Changing the password ends other sessions without saying so | `settings/security/change-password.tsx:245-249` |
| Change email can be submitted unchanged | `settings/account/change-email.tsx:49-51` |
| Removing an application deletes consents one at a time and hides a failure | `oauth-provider/remove-authorization-dialog.tsx:53-70` |
| A menu trigger with no accessible name | `multi-session/manage-account.tsx:91-99` |
| An impersonated session shows no sign of it outside the menu | `admin/stop-impersonating.tsx` is the only piece |
| Errors are a toast plus `console.error` in several pieces | `settings/account/change-avatar.tsx:59-62`, `settings/security/linked-account.tsx:82-90` |
| One file of 1988 lines, another of 529 | `admin/admin-users.tsx`, `settings/security/change-password.tsx` |

## Faults in our screens this reading found

| Fault | Where |
| --- | --- |
| A passkey is removed at one click, with no confirm | [Passkey.component.tsx](../../../packages/access/web/src/Session/Passkey.component.tsx), lines 75 to 86 |
| "Sign in again and retry" with no way to do it | Same file, line 112 |
| The setup key is plain text: no QR code, no copy | [Authenticator.component.tsx](../../../packages/access/web/src/Session/Authenticator.component.tsx), lines 98 to 99 |
| Recovery codes cannot be copied, saved or printed, and nothing asks the person to confirm they kept them | Same file, lines 100 to 105 |
| Once the authenticator is on, the screen is one sentence | Same file, line 183 |
| The handoff code has no copy button | [BrowserHandoff.component.tsx](../../../packages/access/web/src/Session/BrowserHandoff.component.tsx), lines 54 to 62 |
| A handed-off browser cannot be ended from any screen | The description says so, same file, lines 45 to 46 |
| Operator recovery sits inside each person's authenticator dialog | [RecoveryHistory.component.tsx](../../../packages/access/web/src/Session/RecoveryHistory.component.tsx), line 167 |
| An operator signed in as a person sees nothing that says so | No web file mentions it (grep `impersonat` in `packages/access/web/src` and `apps/inventory/src/web`) |
| The menu's label says "Theme and sign out" but it holds seven settings | [AppSidebar.component.tsx](../../../apps/inventory/src/web/Shell/AppSidebar.component.tsx), line 353 |

None of these was seen on screen. They were read from source.

## Open questions for Benjamin

1. **One settings page, or keep the dialogs?** The recommendation is one page with Account and Security tabs,
   reached from one "Settings" item, with the tab in the address.
2. **Which server features with no screen get one in this goal?** Sessions and connected applications have no
   recorded decision against them. Keys do: [Keys have no screen yet](../../../decisions/2026-12-05-keys-have-no-screen-yet.md).
3. **May a person turn their authenticator off, or get new recovery codes?** Both routes are closed today. A person
   who has used most of their ten codes has no way to get more except an operator reset.
4. **May a person see and unlink Google or Microsoft?** Linking happens by itself on a verified address. Nothing
   says whether it can be undone by the person.
5. **Where do the operator's acts live, and how is an impersonated session shown?** Ban, unban, end sessions and
   sign in as have no screen. A banner needs the mark added to the session the browser reads.
6. **How does a person prove it is them again?** Sign out and back in (theirs), or a password or passkey prompt in
   place that keeps the page and the other accounts on the browser.

## Not checked

- No request was sent to our server. "Open" routes are read from configuration and from the installed Better Auth.
- Our app was not run. Our screens were read from source, not seen on screen.
- Nobody signed in to `demo.better-auth-ui.com`.
- Two-factor, connected applications, agent grants, activity, billing and admin have no shadcn docs demo and were not
  seen.
- The passkey rename and delete dialogs, the API key edit and delete dialogs and the unlink flow were not opened (the
  API key "Delete" click did not land in the script).
- No keyboard walk and no screen reader. Roles, labels and where focus lands were read from the page.
- The HeroUI, Solid, React Native and base-ui variants were not read. The Effect variant was skimmed (one file).
- `packages/react` hooks were not read beyond the copy hook and the plugin slot types.
- `core/plugins/billing/vendor-adapters.ts` was not read.
- Whether our API key, consent list and agent routes are all open was not checked.
- `bun run beep docs check` was run on 2026-12-16 and names nothing in this file (frontmatter and links pass).
  `bun run check` as a whole was not run.
