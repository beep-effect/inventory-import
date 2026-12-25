# Sign in and switch accounts

A person signs in, switches between accounts and organizations from the account menu, signs out of a shared
browser, and claims a username to sign in with.

## Sub-features

- `account-switch` adds a second account and switches organization from the account menu.
- `sign-out` leaves a shared browser signed out.
- `handoff` a session handed to another browser cannot be reused.
- `username` a claimed username signs in, and so does the email.

## How to get to it (user POV)

- The account menu, the button named "<person>. Settings, theme and sign out", at the foot of the sidebar.

## Driving it with the sign-in journeys

Preconditions:

- No Dev stack of this checkout is running: each journey starts its own and stops it.

- **Accounts.** Run `bun run beep app journey browser-accounts`.
- **Handoff.** Run `bun run beep app journey browser-handoff`.
- **Username.** Run `bun run beep app journey username`.

## Gotchas

- On `bun run dev`, and on the stack a journey starts, a new browser is already signed in as Dana Whitfield;
  these journeys test the menus, not a cold sign-in page.
- Not run in the trial that wrote this map: each line above is the journey's own description, not verified here.
