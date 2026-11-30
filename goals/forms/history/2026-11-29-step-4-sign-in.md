---
type: History
title: "Step 4: Sign-in and sign-up"
description: What step 4 of the forms plan did, the names it chose, the parity it holds with the browser's own checks, what the layer gained and what changed for the person.
from: goals/forms
---

# Step 4, 2026-11-29

Done on branch `forms/step-4-sign-in`, on top of steps 2 and 3.

## What was built

- `packages/access/web/src/SignIn.form.ts` (kind `form`, exported as `@inventory/access-web/SignInForm`), one file for
  both forms, since they share the email box:
  - `EmailField`: empty (after the browser's sanitizing: newlines out, spaces at either end off) is `emailMissing`;
    one the HTML standard's `type="email"` does not take is `emailRefused`, the sentence the app says of a refused
    email (`sayRequestIssue(["email"])`, "Email was not accepted. Check it and try again.", as Add person says it).
    It sends the sanitized email, as the browser did.
  - `PasswordField` (sign-in): only an empty one is refused. `NewPasswordField` (sign-up): empty, and shorter than
    `shortestPassword` (12, Better Auth's `minPasswordLength`), are two sentences.
  - `SignInForm`: the email and password, read into Better Auth's `Credentials`. `SignUpForm`: the name, email, new
    password and organization name, each read on its own; the name and organization refuse an empty box and one of
    spaces only, and are sent without the spaces around them.
  - `SignInRefused`: Better Auth's refusal, its `reason` the sentence of `authSentence`, unchanged. `sayError` says a
    failure's `reason`, so the form says it with no word of the layer's own.
  - `makeSignInForms({ auth, signedIn })`: the two forms on a Better Auth client. The page's (`signInForm`,
    `signUpForm`) are on `betterAuthClient`, and a good sign-in or sign-up sets `refreshSession`, which the app's
    `SignedIn` keeps mounted, as its `onSignedIn` did. Tests make them on a stand-in client.
- `packages/access/web/src/internal/organizationSlug.ts`: `slugFor`, moved out of the screen unchanged, for sign-up
  and for the page that creates a first organization.
- `packages/access/web/src/SignIn.screen.tsx`: both forms opened with `useForm`, the shown one drawn with `AppField`,
  `TextField` (`type`, `autoComplete` `email`, `current-password`, `new-password`, `name`, `organization`, `required`,
  `maxLength` 100 and 128 as before), `FormProblem` and `SubmitButton`. Switching form copies the email and password
  to the other form, keeps what the other held of its own, lets go of an attempt on its way and clears the refusal,
  as the shared atoms and `submit(Atom.Reset)` did. A test account's button sends the sign-in form's own submit with
  that account, its refusal put on the form shown, as the one atom did. The box atoms `emailTyped`, `passwordTyped`,
  `nameTyped`, `organizationTyped`, the attempt atoms `submitAttempt` and `lastAttempt`, and `Attempt` are gone;
  `git grep -n -E "emailTyped|passwordTyped|nameTyped|organizationTyped|lastAttempt|submitAttempt"` gives none. The
  mode is `shownForm`; `accountPressed` names the test account whose button shows the spinner.
- `apps/inventory/src/web/components/app/SignedIn.component.tsx`: `SignIn` takes no `onSignedIn`.
- `CreateOrganization` stays on its atoms (a one-box action, a non-goal of the goal).
- The layer (`packages/foundation/ui-system/form/src/FormHook.component.tsx`), each with a test in `FormHook.test.ts`:
  - `TextField` takes `maxLength`;
  - `FormProblem`'s `title` is optional: with none, the sentence is drawn as the kit's `FieldError`, a line under
    the boxes, with its reference under it, as the sign-in page said a refusal before;
  - `SubmitButton` is exported and takes `spinner`, the kit's spinner before its words.

## Where Better Auth's refusals go

All of them on the form, none on a box. Better Auth's client gives one failure, `BetterAuthRefused`, with an HTTP
status and Better Auth's sentence, and the driver does not read Better Auth's error code; `authWords.ts` tells apart
only a 429 and a refusal with no sentence. So no refusal says which box it is about, short of reading its English
sentence, and "Invalid email or password" must not say which of the two was wrong. The rest ("User already exists.
Use another email.", the breached password, sign-up closed) are said on the form, as before. Benjamin chose to move
"User already exists" to Email and the breached password to Password later, once the driver reads the error code
([decision](../../../decisions/2026-11-29-where-a-sign-up-refusal-about-one-box-is-said.md)); that is step 4a of the
plan.

## Benjamin's answers

- The boxes' sentences are kept as built: "Give your name.", "Give your email.", "Give your password.", "Use at
  least 12 characters.", "Give the organization a name." ([decision](../../../decisions/2026-11-29-what-the-sign-in-and-sign-up-boxes-say.md)).
- A refusal is a red line under the boxes, with no title, as built ([decision](../../../decisions/2026-11-29-how-sign-in-shows-a-refusal.md)).
- A refusal about one box moves to that box in step 4a, not here ([decision](../../../decisions/2026-11-29-where-a-sign-up-refusal-about-one-box-is-said.md)).
- A name or organization of spaces only is refused, in the sentence of an empty box ([decision](../../../decisions/2026-11-29-a-name-of-spaces-only-at-sign-up.md)).
  The one code change after the first build: the two boxes trim before the check (`named`, through `S.Trim`). The
  name and organization are sent trimmed too: a name with stray spaces around it is the same name, and the slug is
  read from it either way. That part is the agent's reading of the decision, not its words.

## Parity

The page's rule was the browser's own check: `required` on every box, `type="email"`, and `minLength` 12 on a new
password (`maxLength` stops typing, and is kept on the inputs). The old rule has no code to call on Node, so the test
writes the browser's verdict for each typed value from the HTML standard, which Chrome and Firefox implement (a
validity state: valid, `valueMissing`, `typeMismatch`, `tooShort`), and holds the form's `read` equal to it, each
refusal in its box's sentence and each acceptance sending what the browser sent:

- the email box, 14 values, in both forms (spaces only, no `@`, two `@`, a space inside, a hyphen first in the
  domain, two dots; a padded email sent trimmed, capitals kept, `dana@localhost`, an apostrophe and a plus);
- the sign-in password, 4; the new password, 7 (11 characters, 11 accented, 12, 12 spaces, 128); the name and the
  organization, 5 each: empty refused, as `required` refused it; one space and three spaces refused, the decided
  difference from the browser, which let them through (the test counts the two); a name sent as typed, and one with
  spaces around it sent trimmed;
- every box at once in both forms.

Then the old rule was deleted (`noValidate` on the `<form>`). The server keeps its own checks.

The refusal mapping, each through a Save over a stand-in Better Auth client: a wrong email or password on the form,
on neither box; 429 and a refusal with no sentence in `authSentence`'s words; three refusals of a sign-up on the
form; a refused organization on the form, the session not asked again; a test account's sign-in said on the form
shown; a defect as every screen says it; an interrupt as nothing. A good sign-in sends the email trimmed and asks
who is signed in once; a good sign-up makes the account, then the organization with a slug of its name, then asks.

## What changed for the person

- The boxes are checked on the button, then as typed, in the form's words; before, the browser's bubble said one box
  at a time in the browser's own words. Focus goes to the first marked box, as the bubble did.
- A defect (Better Auth's client not loaded) reads "It may not have gone through. Reload the page to see what is
  stored before trying again." with a reference, as `docs/standards/errors.md` says every defect reads; before,
  "Something went wrong. Try again." A refusal with no sentence still reads that.
- A name or an organization name of spaces only is refused at sign-up ("Give your name.", "Give the organization a
  name."); before, the browser let it through and the account or organization was made with it. A name typed with
  spaces around it is stored without them.
- A refusal is written to the app's log once, as every failure `sayError` says is; before, the page said it without.

## Checks

- `bun run sort-imports:fix`, `bun run beep laws module-headers` OK, `bun run config-sync:check` ("540 places
  agree"), `bun run beep laws encoded --write` (it wrote the access web Encoded test for `SignInForm.Encoded`,
  `SignUpForm.Encoded` and `SignInRefused.Encoded`).
- Access web: `tsrs -p tsconfig.json` with no errors, its lint clean, its tests 40 passed in 3 files.
- The form package: its type-check clean, its lint clean, its tests 39 passed in 3 files.
- The app's `test/web/session.test.ts`: 32 passed.
- After Benjamin's answers: access web type-check clean, lint clean, 40 tests passed; the form package's type-check
  and lint clean, 39 tests passed.
- `bun run check:changed`: its result is in the session's hand-back.

Not checked: the size the first download of a signed-out page gains with TanStack Form and the layer, which the sign-in
page now carries (`SignedIn.component.tsx`'s header names the measure, a phone's Lighthouse Performance).

## Seen on screen

Headless browser, the dev server of this branch on port 5174, a fresh database, after the merge of main, "Sign
out" from Dana Whitfield's menu, 2026-11-29.

Sign in:

- Both boxes empty, Sign in: "Give your email." under Email, "Give your password." under Password, both marked;
  focus was in Email.
- Typed `dana` with no click: Email read "Email was not accepted. Check it and try again." Typed on to
  `dana@example-works.test`: its sentence and mark went. `wrongpassword1` in Password: its mark went.
- Sign in: a red line under the boxes, "Invalid email or password"; neither box marked.
- ` dana@example-works.test ` with spaces around it and `local-test-password`, Enter in Password: the Import page,
  signed in as Dana Whitfield, Admin, Example Works (test).
- Signed out, the test account button "Sign in as Marcus Oyelaran": the Import page as Marcus Oyelaran, Editor.

Create an account:

- "Create an account" after the refused sign-in: the email and password typed were kept, the red line was gone.
- All four boxes emptied, Create account: "Give your name.", "Give your email.", "Give your password.", "Give the
  organization a name.", all four marked; focus was in Your name.
- Three spaces in Your name and two in Organization name: each kept its sentence and mark. `short` in Password:
  "Use at least 12 characters."
- Rosa Lindqvist, `marcus@example-works.test`, `a long new password`, Lindqvist Tools: every mark went. Create
  account: the red line "User already exists. Use another email."; no box marked (step 4a moves it to Email).
- "I already have an account": the email and password were kept, the line gone. "Create an account" again: the
  name and organization were still there.
- Email changed to `rosa@lindqvist-tools.test`, Create account: the Import page as Rosa Lindqvist, Admin, Lindqvist
  Tools.

Seen and not mended: after a refusal from the sign-in service, pressed with the mouse, focus was on the page's
body: the button is disabled while it waits, as in Add person. Not seen: the 429 sentence, the spinner on a
button (each answer came too fast to read it), a defect's sentence with its reference, the dark theme, a phone's
width.
