---
type: History
title: "Step 4a: Sign-up refusals on their boxes"
description: Better Auth's error code puts a duplicate email or breached password on the box it refused.
from: goals/forms
---

# Step 4a, 2026-11-29

Built on `forms/step-4a-sign-up-boxes`, cut from step 4.

Better Auth's browser driver keeps the optional error code alongside its HTTP status and sentence. An unknown code
is kept as data. The installed Better Auth 1.7.29 sign-up route emits `USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL`.
Better Auth also defines `USER_ALREADY_EXISTS` for a duplicate account. The Have I Been Pwned plugin emits
`PASSWORD_COMPROMISED`; the app supplies the plugin's sentence.

On Create account, “User already exists. Use another email.” appears under Email. “This password appears in known
data breaches, so it is easy to guess. Choose a different one.” appears under Password. The existing form layer
marks and focuses the box. “Invalid email or password” and other refusals stay under the whole form.

The driver tests read known, missing, unknown and malformed codes through the SDK's fetch boundary. The form tests press
Create account against a stand-in client and check the sentence, the field's error and where the form hook moves
focus. They also check that unknown or missing codes leave the refusal on the form.

The driver, access web and form layer passed type-check, lint and their standard test suites (85, 43 and 39 tests).
The single `check:changed` run passed 67 of 70 tasks, including the app's 150 tests. The defaults and generator
laws passed on focused reruns after their findings were fixed. The lockfile check passed on its own with a writable
Bun temp directory.
The repo CLI's type-check and lint passed after the ledger change. Its suite passed 1,505 tests and timed out at
30 seconds in one child-process test each in `Ending.test.ts`, `PrHook.test.ts` and `PushHook.test.ts`.

## Seen on screen

Headless browser, the dev server of this branch on port 5174, a fresh database, after the merge of main (step 4
included), "Sign out" from Dana Whitfield's menu, "Create an account", 2026-11-29.

- Rosa Lindqvist, `marcus@example-works.test`, `Shelf-lantern-98-quartz-river!`, Lindqvist Tools, Create account:
  "User already exists. Use another email." under Email, Email marked, focus in Email; no line under the boxes.
- Typed one letter with no click: it went into Email, and the sentence and mark went.
- Email changed to `rosa-step4a@lindqvist-tools.test` and Password to `password1234`, Create account: the account
  was made (the Import page as Rosa Lindqvist, Admin, Lindqvist Tools). The local dev server does not ask the breach
  service, so the breached-password sentence on Password was **not seen on screen**; its tests hold it.
- Signed out, Sign in with `dana@example-works.test` and `wrongpassword1`: the red line "Invalid email or password"
  under the boxes, neither box marked. `local-test-password` and Enter: the Import page as Dana Whitfield.

Not seen: the breached password on its box, the dark theme, a phone's width.
