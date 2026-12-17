---
type: Research
title: Our auth screens as a person sees them
description: A look on 2026-12-16 (main at 42adec8bc8) at every sign-in, account, organization, device and consent screen in a headless browser at 1440 x 900 and 390 x 844, light and dark, with what each one showed, what was measured, and what is wrong for the person, ranked by harm.
---

# Our auth screens as a person sees them

Seen from the worktree `.claude/worktrees/auth-ui` (branch `auth-ui/exploration`, commit `42adec8bc8`) on 2026-12-16.
Nobody changed app code. This file is the only file written in the repository.

"Real" below means the local server answered and the screen was driven end to end. "Drawn" means the server
feature is off locally, so the screen was drawn by rewriting the session answer inside the test browser; nothing
past the first press is a real end to end. "Not seen" means described from code only. "Not checked" means nobody
looked.

## How it was run

| Thing | Value |
| --- | --- |
| Command | `bun run --cwd apps/inventory dev --port 5188 --strictPort`, started in the background and stopped at the end (port 5188 confirmed free) |
| One change to my own process only | `CURL_CA_BUNDLE` pointed at the Portless CA file, because the start refused with "Trust the local HTTPS certificate" and this account has no sudo. No file was changed |
| Address | `https://inventory-vite-auth-ui-1vrf88e.localhost:2443` |
| Browser | Chromium headless shell 159, driven by Playwright from a helper outside the repository. Every request that did not go to the local address was blocked |
| Sizes and themes | 1440 x 900 and 390 x 844, each in Light and Dark (the app's own stored theme) |
| Sample data | `items_messy.csv` through "Use items_messy.csv", only to reach the sign-out confirmation |
| Standards read | [ui.md](../../../docs/ui.md), [sign-in.md](../../../docs/standards/sign-in.md), [forms.md](../../../docs/standards/forms.md), [phone.md](../../../docs/standards/phone.md), [building-screens.md](../../../docs/standards/building-screens.md), [screen-review.md](../../../docs/reviewing/screen-review.md) |

### What is off locally, and how it was drawn

The session answer (`GET /api/v1/identity/session`) carries a `features` block and the screens draw from it. On a D1
site these are off: passkey, authenticator, email code, work account (SSO) and the Turnstile check. They turn on
only where the PostgreSQL trial database is bound
([AuthTrial.layer.ts](../../../apps/inventory/src/server/AuthTrial.layer.ts) lines 105 to 113,
[WorkerApp.layer.ts](../../../apps/inventory/src/server/WorkerApp.layer.ts) lines 76 to 127). Google and Microsoft
need client ids and secrets. Every one of these needs a provider (a PostgreSQL database through Hyperdrive, Resend
for email, a Turnstile site, OAuth apps), so none could be turned on for this run.

For each, the session answer was rewritten in the test browser so the screen drew. Where a second step needed a
server answer, that answer was faked in the browser too, and the row says so. The real local server answered 404 to
`email-otp/*`, `request-password-reset`, `authenticator/settings`, `account-recovery/activity` and
`passkey/list-user-passkeys`, and the "server off" rows record what the person reads then.

`TEST_ACCOUNTS=false` was drawn the same way (`features.testAccounts` set to none). The file that holds the local
settings could not be read in this run, so the server with test accounts really off was not checked.

## Inventory: every screen and state

Each row was looked at in four variants (1440 light, 390 light, 1440 dark, 390 dark) unless it says otherwise.

### Signed out

| Screen or state | How seen | What the person sees |
| --- | --- | --- |
| Sign-in page with test accounts | Real | Two cards side by side at 1440 (sign-in, and four test accounts each with a small "Sign in" button). 12 controls. At 390 the cards stack and the page is 1223 px tall |
| Sign-in page without test accounts | Drawn | One card 384 px wide, 32 px under the header, not centred in the height. 7 controls: skip link, theme toggle, "Email or username", "Password", "Sign in" (filled), "Create an account" (ghost), "Use a handoff code" (quiet link). A line "You last signed in with a password on this browser." sits above the button |
| Empty boxes, Sign in pressed | Real | "Give your email or username." and "Give your password." under the boxes, both marked invalid, focus on the first box |
| Malformed email | Real | "Enter an email address or a username of 3–30 letters, digits, periods or underscores." on the box |
| Wrong password | Real | Red line over the form: "The email or password is wrong. Check both, then sign in again." The password stays typed. `POST /api/auth/sign-in/email` answered 401 |
| Sign-up | Real | Four boxes ("Your name", "Email", "Password" with hint "At least 12 characters.", "Organization name"), "Create account", "I already have an account" |
| Sign-up, empty | Real | Four sentences, one on each box, focus on the first |
| Sign-up, bad email and short password | Real | "Email was not accepted. Check it and try again." The password shows the hint "At least 12 characters." and the error "Use at least 12 characters." together |
| Sign-up, email already used | Real | On the Email box: "An account with this email already exists. Sign in instead, or use another email." (422). Focus moves to Email |
| Sign-up that succeeds | Real | Straight into the app on Import. No welcome and no address check. An organization with a name already in use was accepted |
| Handoff view ("Sign in from another browser") | Real | One box that hides what is typed, "Sign in", "Back to sign in" |
| Handoff, wrong code | Real | Unstyled black line: "Could not sign in with that code. Create a new one in your signed-in browser." The box is emptied |
| Handoff, right code | Real | A second browser opened signed in as the account that made the code. A second use was refused |
| Sign-in with every method on | Drawn | 13 controls in one card: Sign in, Create an account, "Or", four outline buttons (passkey, Google, Microsoft, work account), four stacked quiet links ("Forgot your password?", "Email me a sign-in code instead", "Verify your address", "Use a handoff code"). The card is about 890 px tall and the page scrolls at 1440 x 900 (scroll height 1010) |
| Passkey, Google, Microsoft pressed | Drawn, server off | Plain black text between the buttons: "Passkey sign-in did not finish…", and one shared "That provider did not sign you in…" under Microsoft |
| Email code view | Drawn | Title, one line, an Email box, a filled button, "Back to sign in" |
| Email code view, send pressed | Drawn, server off | `POST /api/auth/email-otp/send-verification-otp` answered 404: "The request could not be completed. Try again." |
| Email code, code step | Drawn, send answer faked | A plain six-digit box. The address the code went to is not shown. Focus does not move to the code box |
| Reset password view | Drawn | Before anything is sent the card already says "If this address can …, check its inbox for a six-digit code." |
| Reset password, send pressed | Drawn, server off | 404: "The password was not reset. Try again." |
| Reset password, code step | Drawn, send answer faked | Code box and "New password" with no hint about length |
| Verify address view, send pressed, code step | Drawn, server off, then faked | Same shape and the same early "check its inbox" line. Server off: "The address was not verified. Try again." |
| Work account view | Drawn | One Email box and a button. Server off: "Work account sign-in did not start for that email…" |
| Turnstile check on the form | Drawn | An empty gap 96 px tall above the boxes. The console logged a refused frame (`frame-ancestors 'none'`). The real widget was not seen |
| Authenticator step after the password | Drawn | No card. A 16 x 16 checkbox "Trust this browser" above the code box, an outline "Use a recovery code", and a bare text link "Start sign-in again". Two `main` elements on the page |
| Authenticator step, code refused | Drawn, server off | "Inventory could not confirm that entry. Try again." (404) |
| "Still signed in on this browser" card | Not seen | [ContinueAsAccount.component.tsx](../../../packages/access/web/src/Session/ContinueAsAccount.component.tsx) |
| Sign-up closed, or by invitation | Not seen | Words only: [AuthWords.data.ts](../../../packages/access/web/src/Access/AuthWords.data.ts) lines 37 and 38 |
| Too many attempts (429) | Not seen | Words only: [AuthWords.data.ts](../../../packages/access/web/src/Access/AuthWords.data.ts) line 17 |

### Signed in

| Screen or state | How seen | What the person sees |
| --- | --- | --- |
| Account menu, local | Real | One menu 239 x 742 px with 15 items: name and email, Theme (3), Language (4 in development), "Sign in as a test account" (4), then "Accounts on this browser", "Sign in on another browser", "Sign-in username", then "Sign out of all accounts on this browser" on two lines |
| Account menu, every feature on | Drawn | 19 items, 870 px tall of 900. At 390 it is 776 px tall and scrolls. Adds "Authenticator app", "Passkeys", "Verify email", "Email address" |
| Accounts on this browser | Real | Title, one line, the current account, and a filled "Sign in to another account" |
| Accounts, "Sign in to another account" | Real | The whole sign-in card inside the dialog, with its own h1 "Sign in" under the dialog's title, and the line "New accounts are added by the person who runs this app" |
| Accounts, after a second account signs in | Real | The dialog vanishes. The page still shows the first account, with a notice: "We could not tell who you are / You are signed in as someone else in this browser. Reload to carry on as them." and a Reload button. At 390 the notice is behind the open drawer |
| Accounts, two accounts | Real, 1440 only | Two filled buttons: "Switch to Qa Person" and "Sign in to another account", and an outline "Sign out Qa Person". The 390 run errored: not checked |
| Accounts, after "Switch to …" | Real | The same "We could not tell who you are" notice and Reload |
| Sign in on another browser | Real | A description and "Create handoff code" |
| Handoff code made | Real | A 32-character code in a read-only box, "Use it once within three minutes." No copy button, no link, no QR. At 390 the code is cut off in the box |
| Sign-in username | Real | One box, a hint, "Save username". A bad name gives the browser's own bubble "Please match the requested format." A good name gives "Username saved.", and signing in by that name then worked |
| Authenticator app | Drawn, server off | "Could not load authenticator settings." and "Could not read account activity. Try again" |
| Authenticator app, setup | Drawn, answers faked | Password box, then the setup key as text, ten recovery codes as text, a code box, and "Account activity". No QR code. No copy or download of the codes |
| Passkeys | Drawn, server off, then faked | Server off: "Could not load your passkeys. Try again". Faked list: each passkey by name or "Passkey", a Remove button with no confirmation and no date; a name is required before "Add passkey" |
| Verify email | Drawn | The same early "check its inbox" line as the signed-out view |
| Email address (change) | Drawn, second step faked | Two steps. Every button is outline: no filled button in the dialog |
| Organization switcher | Real | A menu "Organizations" with two items 229 x 32 px and a check on the current one. Switching shows a toast "Switching to Sample Supply Co. (test)". No "create organization", no organization settings, no role shown |
| People | Real | Three people in a table, then "Teams" and "Defined roles" below it on the same fixed-height page |
| People, add a person | Real | Dialog with Email and Role. Focus lands on Email |
| Add a person, empty, malformed, unknown | Real | "Give the email the person signed up with." / "Email was not accepted. Check it and try again." / "Nobody has signed up with nobody-here@example.test yet. Ask them to create an account, then add them here." |
| Add a person, role list open | Real | The three roles |
| People, remove | Real, 1440 only | "Remove Marcus Oyelaran? They lose access to Example Works (test) at once. Their account and what they imported stay." Keep (outline, focused), Remove (filled green). At 390 the Remove button was not found: not checked |
| People, teams and roles | Real | Full-width boxes whose only visible words are the placeholders "Floor" and "floor-lead". A ghost button in the middle reads "Take away ac read". Team "Delete" asked nothing |
| Sign-out with nothing pending | Real | Signs out at once, of every account |
| Sign-out with a stalled upload | Real | "Sign out and discard unsaved work? / 1 file not uploaded." Stay signed in (outline, focused), "Sign out of all accounts on this browser" (filled green, 281 x 36). "Stay signed in" kept the session |
| Sign-out with decisions not saved | Not seen | Words: [SignOut.catalog.ts](../../../packages/access/web/src/Session/SignOut.catalog.ts) |
| Device page, signed in | Real | No header, no mark, no account, no organization. A card flush at the top: "Approve this device / A device is asking to read the items of this organization. / Enter the code the device showed." Continue is disabled until something is typed |
| Device page, code not known | Real | `GET /api/auth/device` answered 400: "This code could not be read." Then there is no box and no button |
| Device page, signed out | Real | The ordinary sign-in page under the tab title "Approve this device" |
| Device page, valid code, approve, deny | Not seen | Needs the device plugin's routes, which this stage does not serve |
| Consent page, no client named | Real | "This address does not name a client." Deny and "Allow" stay enabled (corrected by [report 09](09-claims-checked.md): "Allow access" is the card's title, the button reads "Allow"). Also no shell |
| Consent page, client id given | Real | `GET /api/auth/oauth2/public-client` answered 404: "This client could not be read." Allow then answered 400: "The choice could not be saved." |
| Consent page for a real client | Not seen | Needs a registered client |
| No organization, may create one | Drawn | "Create your organization / You will be its admin. Everything you add belongs to it." One box, "Create organization", "Sign out". It does not say which account is signed in |
| No organization, must wait | Drawn | The h1 is a whole sentence, "An operator or an admin adds you to an organization", with a lone ghost "Sign out" |
| Session ended in another window | Real, light only | The open page shows "We could not tell who you are / Reload the page. If it happens again, sign in again." over the old screen. After Reload: the plain sign-in page, with no word that the session ended |
| Operator's recovery history | Not seen | [RecoveryHistory.component.tsx](../../../packages/access/web/src/Session/RecoveryHistory.component.tsx) |

## Measurements

| Measure | Value | Rule |
| --- | --- | --- |
| Console on the sign-in page | No error from the app. Development only: the React Grab pill asked for an outside address, which was blocked | none |
| Page scrolls at 1440 x 900 | No, on the local sign-in page. Yes, with every method on (1010 px) | one screen |
| Reaches past the right edge at 390 | Nothing, on every signed-out screen and every dialog (the edges check returned an empty list) | [phone.md](../../../docs/standards/phone.md) line 27 |
| People table scrolls sideways at 1440 | Yes: 1130 px of content in a 1110 px frame | no sideways scroll |
| People rows wholly in view at 1440 x 900 | 2 of 3 | the table should have the room |
| Filled buttons on the sign-in page | 1 | [ui.md](../../../docs/ui.md) line 39 |
| Filled buttons in the two-account dialog | 2 | [ui.md](../../../docs/ui.md) line 39 |
| Filled buttons in "Email address" | 0 | [ui.md](../../../docs/ui.md) line 39 |
| Lowest text contrast | 7.41:1 light and 7.36:1 dark (muted text). Body text 16.97:1 and 18.07:1 | 4.5:1 |
| Focus when the sign-in page opens | Nowhere (the document body) | none stated |
| Focus when a signed-out view opens or closes | Nowhere. "Back to sign in" also leaves focus on the body | [ui.md](../../../docs/ui.md) line 125 |
| Focus after a refusal | On the first marked box for box errors. After a wrong password pressed by mouse: on the body. Pressed by Enter: stays in the password box | [forms.md](../../../docs/standards/forms.md) FO-6 |
| Focus when a dialog opens | On the Close button for Accounts, Username and Authenticator. On the first action for Handoff and Email address. On the box for Passkeys, Verify email and Add a person | first box |
| Escape in a dialog | Closes it and returns focus to the menu's button. Tab stays inside | pass |
| Tab order | Follows the page top to bottom on every screen. The focus ring is visible on every control | pass |
| Dialog position | Every dialog and alert dialog sits at x 0, y 0: 512 px wide at 1440, 358 px wide at 390. Measured on Accounts, Username, Add a person, Remove person and Sign-out | centred |
| Target heights at 390 | Boxes and buttons 36 px. Quiet links, menu items and test-account buttons 32 px. People "Remove" 62 x 24. Dialog Close 16 x 16. "Trust this browser" 16 x 16 | 44 px, [phone.md](../../../docs/standards/phone.md) line 26 |
| Presses to reach an account setting | 2 at 1440 (menu, item). 3 at 390 (drawer, menu, item). By keyboard, 14 presses of the down arrow from the top of the menu reach "Sign-in username" | none stated |
| Controls on the sign-in card | 7 locally, 12 with the test accounts, 13 with every method on | none stated |
| First visit on a device set to dark | Light. The page follows the device only after the person picks "System" | none stated |

### Presses to each account setting

| Setting | Where it is | Presses at 1440 | Presses at 390 |
| --- | --- | --- | --- |
| Theme | Account menu, radio | 2 | 3 |
| Language | Account menu, radio | 2 | 3 |
| Another test account | Account menu | 2 | 3 |
| Authenticator app | Account menu, then a dialog that asks for the password first | 2, then password | 3, then password |
| Passkeys | Account menu, then dialog | 2 | 3 |
| Accounts on this browser | Account menu, then dialog | 2 | 3 |
| Sign in on another browser | Account menu, then dialog, then "Create handoff code" | 3 | 4 |
| Sign-in username | Account menu, then dialog | 2 | 3 |
| Verify email | Account menu, then dialog | 2 | 3 |
| Email address | Account menu, then dialog | 2 | 3 |
| Sign out | Account menu | 2 | 3 |
| Organization | Switcher at the head of the sidebar | 2 | 3 |
| Name, picture, password, list of sessions, delete account | Nowhere | no screen | no screen |

## What is wrong for the person, most harmful first

| # | What is wrong | Where it was seen | Evidence in code |
| --- | --- | --- | --- |
| 1 | **Every dialog opens in the top-left corner of the window**, not in the middle. At 1440 a 512 px box sits flush against the top and left edges while the dimmed page fills the rest. All account dialogs, Add a person, Remove person and the sign-out confirmation do it | Real, both sizes, both themes | The kit's `DialogContent` and `AlertDialogContent` classes carry no position: [PopupParts.data.ts](../../../packages/foundation/ui-system/ui/src/components/PopupParts.data.ts) lines 31 to 33 and 68 to 70. Commit `60e3cdedf8` (2026-12-09) removed the fixed, centred classes, on the note that the popover box centres itself; the computed style in the page is `margin: 0px` |
| 2 | **A person who forgets a password has no way back on any D1 site.** "Forgot your password?" appears only where email code is on, and that is off on D1. There is also no address check and no invitation: an admin can add only someone who already signed up | Real (the link is absent locally) | [OtherSignInMethods.component.tsx](../../../packages/access/web/src/SignIn/OtherSignInMethods.component.tsx) lines 40 to 42; the unknown-email sentence in Add a person |
| 3 | **Adding or switching an account ends on an error-looking notice.** After signing in a second account, or pressing "Switch to …", the dialog vanishes and the page says "We could not tell who you are" with a Reload button. At 390 the notice is behind the open drawer, so nothing seems to happen | Real | Words: [Failure.catalog.ts](../../../packages/client/src/Failure.catalog.ts) lines 117 to 119. The dialog closes itself when the page is stale: [BrowserAccounts.component.tsx](../../../packages/access/web/src/Session/BrowserAccounts.component.tsx) lines 115 and 116 |
| 4 | **The device page is a dead end after one wrong code**, and the device and consent pages show no shell: the person approving access cannot see which account or organization they are approving for. The consent page keeps "Allow access" enabled when it has just said no client is named | Real | `/consent` and `/device` are drawn outside the app shell: [App.component.tsx](../../../apps/inventory/src/web/Shell/App.component.tsx) lines 82 to 91. The code box is drawn only while the address carries no code, so a refused code leaves the failure line alone: [Device.screen.tsx](../../../packages/access/web/src/Device/Device.screen.tsx) lines 41 to 46 and 76 to 82. Allow is disabled only while saving: [Consent.screen.tsx](../../../packages/access/web/src/Consent/Consent.screen.tsx) lines 71 to 74 |
| 5 | **The People page squeezes its table to two rows** and puts raw team and role controls under it: boxes named only by a placeholder, a button reading "Take away ac read", and a team Delete that asks nothing | Real | [Groups.component.tsx](../../../packages/access/web/src/People/Groups.component.tsx) lines 85 to 88, 155, 221 to 224 and 254 |
| 6 | **Account settings are one long menu.** Theme, language, test accounts and five to nine unlabelled settings share one list 742 to 870 px tall. There is no account page, and no way to change a name, a picture or a password, see sessions or delete the account. The only sign-out ends every account on the browser | Real and drawn | [AppSidebar.component.tsx](../../../apps/inventory/src/web/Shell/AppSidebar.component.tsx) lines 283 to 310 and 373 to 380 |
| 7 | **Two kinds of form on one surface.** Sign-in, sign-up and Add a person mark each box with a sentence and move focus. Handoff, username, email code, passkeys, authenticator and create-organization use the browser's own bubbles ("Please fill out this field.", "Please match the requested format.") and unstyled black text for a refusal | Real and drawn | [BrowserHandoff.component.tsx](../../../packages/access/web/src/Session/BrowserHandoff.component.tsx) lines 99 to 113; [UsernameDialog.component.tsx](https://github.com/beep-effect/inventory-import/blob/3a732f3c417933153fbfa8bea461c8c0539a08fa/packages/access/web/src/Session/UsernameDialog.component.tsx) line 54; [EmailCodeFlow.component.tsx](https://github.com/beep-effect/inventory-import/blob/42adec8bc8286d01da0018d8aa8b7c080837e31d/packages/access/web/src/SignIn/EmailCodeFlow.component.tsx) lines 69 to 77 and 96 to 98 |
| 8 | **Focus is not looked after.** Nothing takes focus when a view or a step opens. Three dialogs open with focus on the 16 x 16 Close button. A wrong password pressed by mouse drops focus to the page. A hidden status line keeps the sentence of the previous refusal, so a screen reader can hear an old error on a new view | Real | The status line was read in the page; the close button is [dialog.tsx](../../../packages/foundation/ui-system/ui/src/components/dialog.tsx) lines 47 to 52 |
| 9 | **On a phone no auth control is 44 px high.** Boxes and buttons are 36, links and menu items 32, People "Remove" 24, Close and the "Trust this browser" box 16 | Real | [phone.md](../../../docs/standards/phone.md) line 26 |
| 10 | **Setting up a second factor is typing by hand.** The setup key and ten recovery codes are plain text with no QR code and no copy or download. A handoff code is 32 characters with no copy button and is cut off at 390. Removing a passkey asks nothing | Drawn (authenticator, passkeys), real (handoff) | [Authenticator.component.tsx](../../../packages/access/web/src/Session/Authenticator.component.tsx) lines 86 to 121; [BrowserHandoff.component.tsx](../../../packages/access/web/src/Session/BrowserHandoff.component.tsx) lines 57 to 62; [Passkey.component.tsx](../../../packages/access/web/src/Session/Passkey.component.tsx) lines 74 to 85 |
| 11 | **"Check its inbox" is said before anything is sent** on reset password, verify address and the Verify email dialog | Drawn | The status paragraph is always rendered: [EmailCodeFlow.component.tsx](https://github.com/beep-effect/inventory-import/blob/42adec8bc8286d01da0018d8aa8b7c080837e31d/packages/access/web/src/SignIn/EmailCodeFlow.component.tsx) lines 147 to 149 |
| 12 | **With every method on, the sign-in card is a pile.** 13 controls, taller than a 900 px window, provider buttons with words only and no marks, four stacked quiet links that include "Verify your address", and a refusal printed as black text between two buttons | Drawn | [SocialSignIn.component.tsx](../../../packages/access/web/src/SignIn/SocialSignIn.component.tsx) lines 27 to 76; [OtherSignInMethods.component.tsx](../../../packages/access/web/src/SignIn/OtherSignInMethods.component.tsx) lines 57 to 66 |
| 13 | **The first screen looks unfinished.** The card hangs 32 px under the header with the lower half of the window empty. The header shows a mark and no product name, and it is far wider than the card (mark at x 230, card from 528 to 912). A device set to dark still gets a light page on a first visit | Real | [SignInForms.component.tsx](../../../packages/access/web/src/SignIn/SignInForms.component.tsx) lines 405 to 428 and 566; [theme-init.js](../../../apps/inventory/public/theme-init.js) lines 10 to 13; [Theme.atoms.ts](../../../packages/foundation/ui-system/ui/src/Theme.atoms.ts) lines 44 to 50 |
| 14 | **A confirm that removes or ends something looks like a confirm that adds something.** "Remove" a person and "Sign out of all accounts on this browser" are the same filled green as "Sign in" | Real | [SignOutDialog.component.tsx](../../../packages/access/web/src/Session/SignOutDialog.component.tsx) lines 63 to 66 |
| 15 | **Developer words reach the person.** "scope" and "client" on the consent page, "This grants one scope. You can revoke it later.", "Take away ac read", "handoff code" | Real | [Consent.screen.tsx](../../../packages/access/web/src/Consent/Consent.screen.tsx) line 59; [Consent.atoms.ts](../../../packages/access/web/src/Consent/Consent.atoms.ts) lines 54 to 55 |
| 16 | **Sign-up leaves loose ends.** A second organization with a name already in use is accepted. The Email box says an account exists for an address. "Email was not accepted." does not say why. The password shows its hint and its error at once | Real | [SignInForms.component.tsx](../../../packages/access/web/src/SignIn/SignInForms.component.tsx) lines 122 to 161 |
| 17 | **Two faults a person does not see but a build will.** With passkeys and authenticator both on, React logs "two children with the same key". The authenticator sign-in step draws a second `main` inside the page's `main` | Drawn | [AppSidebar.component.tsx](../../../apps/inventory/src/web/Shell/AppSidebar.component.tsx) lines 329 and 330; [Authenticator.component.tsx](../../../packages/access/web/src/Session/Authenticator.component.tsx) lines 228 and 250 |
| 18 | **After a session is ended elsewhere, the sign-in page says nothing about it.** The person reloads into a plain "Sign in" | Real, light only | The "You were signed out" alert exists at [SignedIn.component.tsx](../../../apps/inventory/src/web/Shell/SignedIn.component.tsx) line 57 and did not show on this path |

## Against each standard

| Standard | Rule | Result |
| --- | --- | --- |
| [sign-in.md](../../../docs/standards/sign-in.md) | Development opens signed in as the first test account; the user menu signs in as another in one click; after a sign-out the sign-in page offers each account in one click | Met, seen |
| [sign-in.md](../../../docs/standards/sign-in.md) | `bun run start` shows the sign-in page | Not checked |
| [forms.md](../../../docs/standards/forms.md) | FO-6, mark every problem and focus the first marked box | Met on sign-in, sign-up and Add a person. Missed on handoff, username, email code, passkey name, authenticator and create-organization, which rely on the browser's bubbles |
| [forms.md](../../../docs/standards/forms.md) | FO-7, a refusal about a box is said on that box | Met for "already exists" on Email. Missed for a wrong handoff code and a wrong six-digit code, which print a loose line |
| [ui.md](../../../docs/ui.md) | Line 39, one filled button per surface | Met on the signed-out screens. Missed in the two-account dialog (2) and in "Email address" (0) |
| [ui.md](../../../docs/ui.md) | Line 37, red text is `text-destructive` | Missed: refusals in handoff, email code, provider buttons, passkeys and username are plain black text |
| [ui.md](../../../docs/ui.md) | Line 125, keyboard works, focus is visible, inputs have labels | Keyboard and ring met. Labels missed on "Team name", "Role name" and the device code, which have only an `aria-label` and a placeholder |
| [phone.md](../../../docs/standards/phone.md) | Line 26, targets at least 44 px | Missed on every auth control |
| [phone.md](../../../docs/standards/phone.md) | Line 27, nothing past the right edge | Met on every screen measured |
| [building-screens.md](../../../docs/standards/building-screens.md) | Use the kit's parts and the form layer | Mixed, as rows 7 and 17 say. The census of which screens use the form layer is in the sibling report on our auth surface, not repeated here |
| [screen-review.md](../../../docs/reviewing/screen-review.md) | Newcomer question, blind reviewers, an estimate from Benjamin | Not run. This pass fixed the shots and measured; nobody scored them |

## What this run left behind

All of it was made through the app's own screens, in the local development database of this worktree only.

| Left behind | Can the app remove it |
| --- | --- |
| An account "Qa Person" (`qa-auth-screens-1@example.test`, username `qa_person`) and its organization, a second "Example Works (test)" | No screen removes an account or an organization |
| Four draft imports of `items_messy.csv` by Dana Whitfield in Example Works (test), started 5:49 to 5:51 PM | No. Remove was pressed on two of them 34 times in all and each time the server answered 503: "The records could not be reached. items_messy.csv was not removed." The server log names a D1 write error. Two other drafts were removed normally (204). This is outside auth and was not looked into |
| Two teams | Made and deleted again. People reads "No teams yet." |

No stored row was edited by hand.

## Not checked

- Email code, password reset, address check, email change, passkeys, authenticator, work account, Google, Microsoft,
  One Tap and the Turnstile widget against a real server. Each needs a provider. They were drawn in the browser only.
- The server with `TEST_ACCOUNTS=false`, and a production build (`bun run start`).
- A valid device code, approve and deny, and consent for a registered client.
- The "Still signed in on this browser" card, the "decisions not saved" count in the sign-out confirmation, the 429
  sentence, sign-up closed or by invitation, and the operator's recovery history.
- Spanish, a 768 px window, and the account menu as a viewer or an editor.
- People at 390 beyond the first look: the Remove button was not found there. The two-account dialog at 390.
- A screen reader. The stale status sentence was read from the page, not heard.
- The top-left dialog in a full Chrome. It was measured in headless Chromium 159 only.
- Dark for the ended-session screens.
