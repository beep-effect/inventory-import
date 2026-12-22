---
type: History
title: Discord on the local sign-in and Security screens
description: The sign-in button follows the session flag, and a signed-in test account can see the linking action.
---

# Discord on the local sign-in and Security screens

On December 21 I opened the local Vite app from the web-41 branch based on
`b58ab1f953`. I migrated a local database and used synthetic provider settings.
The [decision](../../../explorations/alchemy-domain/decisions/2026-12-14-moves-8-to-10-brief-recommendations-adopted.md)
allows a connection only from an existing session.

## Signed out

I disabled test accounts, opened the sign-in page and typed
`discord-check@example.invalid` in “Email or username”. I left the password empty
and submitted nothing. I repeated that check with the Discord secret setting removed.

| Local settings | Session response | Buttons under the form |
| --- | --- | --- |
| Both values present | 200, `features.discord` true | One outline “Sign in with Discord” |
| Client ID alone | 200, `features.discord` false | No Discord button |

Both screens kept one filled “Sign in” submit. The “Create an account” and “Use a
handoff code” controls remained available.

With both settings present I opened `/sign-in` with these synthetic `error` values.
The card showed its own messages. Adding `error_description=PrivateMarker` to the
unverified-email address did not display the marker.

| Code | Text on the card |
| --- | --- |
| `email_not_found` | Your provider did not share an email address. Allow email access or sign in another way. |
| `discord_email_unverified` | Verify your email address in Discord, then try again. |
| `discord_link_required` | This email already has an account. Sign in with your password, then connect Discord in Security. |
| `signup_disabled` | New accounts are not open here. Ask the person who runs this app to add your email, then try again. |

## Signed in

I enabled the local test accounts and opened Settings → Security as the seeded Dana
account. “Linked sign-ins” showed “This account has no linked sign-ins.” and one
outline “Connect Discord” button. Opening the same page with `link=discord`,
`error=discord_email_unverified` and the private marker showed “Discord could not be
connected. Check your Discord email and try again.” The marker stayed out of the page.

## Not verified

The [screen test](../../../packages/access/web/test/SignIn/SignIn.form.test.ts)
also covers the first render before a session answer. Hosted CI runs that test.
I did not deploy a stage. I did not press either Discord action. The actual provider
callback remains unverified. Discord's authorization screen, after either action,
would need a real Discord application and account.
