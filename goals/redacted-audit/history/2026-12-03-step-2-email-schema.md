---
type: History
title: "Step 2, the email schema: vendored, and the emails that decode differently, counted"
description: Benjamin's go-ahead for the remaining steps, the vendor sync that brings @beep/schema/Email, every seeded and fixture email decoded by today's rules and the kit's, what of the stored emails could and could not be counted, and his three answers.
from: goals/redacted-audit
---

# Step 2, 2026-12-03

## The go-ahead

Benjamin asked on 2026-12-03 for the goal to be seen through to completion, after step 1 merged (pull request 829).
That starts steps 2 to 8; the plan's other items under "Benjamin's" are still asked as each step meets them.

## The vendor sync

`VendorSubset.data.ts` names `@beep/schema/Email` as an entry and `Email.test.ts` as a test of the package. `bun run
beep vendor sync --from <beep-effect> --commit ea60abd2cf687e82d7d72d6bdbed889a7e9458f5` (the commit already
recorded, so no other vendored file changed) brought `src/Email.ts`, `src/internal/email.ts` and `test/Email.test.ts`,
and the export `./Email` in the package's `package.json`. `bun run beep vendor check` passes; the package's 9 test
files (81 tests) pass, the kit's two Email tests among them. Nothing in access changed.

As step 1 read: `internal/email.ts` imports only `effect/Schema`, `effect/SchemaTransformation` and `./SchemaId.ts`.

## The count

Every email-shaped string in the tracked files under `apps/`, `packages/` (the vendored kit left out) and
`.github/` was collected (428 hits), the ones that are not account emails dropped (action and package versions,
`user.email=t@t` of a git config in a tool test, and `a@b` and `a@x`, the search cutting `a@b@c.test`), and the 79 distinct inputs left decoded by six rules: today's
`AccountEmail`, `EmailToFind` and `SignUpEmail`, the sign-in form's browser-parity pattern, Better Auth's own check
(better-auth 1.7.29: `z.email()` of zod 4.6.7, then `toLowerCase()`), and the kit's `Email`. The sample files in
`apps/inventory/public/samples/` hold no email. The seeded accounts are the five of `TestAccounts.config.ts`, all lower
case, all decoded alike by every rule.

Against `AccountEmail`, 20 of the 79 inputs decode differently with the kit's `Email`, of three kinds:

| Kind | Inputs | Today | The kit |
| --- | --- | --- | --- |
| Capitals | 15 (`Sam@Example.test`, `Dana@Example-Works.TEST`, `ADA@EXAMPLE.COM`, ...) in 12 test files and `Stage.schema.ts`'s example | `AccountEmail` keeps the case; `EmailToFind`, `SignUpEmail` and Better Auth lower it | lowered, as `EmailToFind`, `SignUpEmail` and Better Auth already do |
| Spaces around | 4 (`" dana@example-works.test "`, a tab, a no-break space, an ideographic space) in `SignIn.form.test.ts` and access-domain's `SignUp.test.ts` | `AccountEmail` refuses; `EmailToFind` and `SignUpEmail` trim | trimmed |
| No dot after the `@` | 1, `dana@localhost`, in `SignIn.form.test.ts` (expected valid, by the browser's rule) and `apps/model/test/SignUp.test.ts` (expected refused) | `AccountEmail`, `EmailToFind`, `SignUpEmail` and the sign-in form take it; Better Auth refuses it | refused |

The question asked of Benjamin said four inputs of the last kind; the recount is one: `a@b` and `a@x` were the
search cutting `a@b@c.test` (which every rule refuses), and `t@t` was a git config. His answer does not rest on the
number.

Inputs that every rule refuses alike (`a@b@c.test`, `dana@`, `@example.test`, an address over 254 characters, a
quoted local part) do not differ. The kit accepts some local parts Better Auth refuses (`dana!x@example.test`,
`dana..x@example.test`, `.dana@example.test`), as today's `AccountEmail` does: Better Auth still refuses them at
sign-up, so no such account is stored.

## The stored emails

What was counted: every way an email reaches the `user` table. Better Auth's sign-up checks it with zod and stores
it lowercased (`sign-up.mjs:151`, `:158`); its sign-in looks it up lowercased (`sign-in.mjs:318-320`). The seeded
accounts go through the same sign-up. No route here changes a stored email (no `changeEmail`, no admin plugin), and
the only `INSERT INTO user` outside Better Auth is a test's (`People.slow.test.ts:46`). So every stored email is lower
case, and the kit lowers nothing in it.

Zod accepts three shapes the kit refuses: a domain label ending in `-` (`dana@ab-.test`), a label over 63 characters,
an address over 254 (the last is refused by today's `AccountEmail` too). The browser's email box refuses all three,
so only a direct call to the API could have stored one.

What could not be counted: the rows of any deployed stage (the development guest reaches no stage's D1), and the
`SIGN_UP` and `PREVIEW_ACCESS` lists, which are GitHub secrets. No local D1 was present to read.

## Asked and answered

By dialog on 2026-12-03, each the recommendation:

- [An email with no dot after the @ is refused at the box](../../../decisions/2026-12-03-an-email-with-no-dot-after-the-at-is-refused-at-the-box.md):
  the kit's rule at sign-in, sign-up and Add person.
- [A SIGN_UP entry that is no email stops the deploy](../../../explorations/ideal-architecture/decisions/2026-12-03-a-sign-up-entry-that-is-no-email-stops-the-deploy.md),
  named by its position.
- [A stored email the kit refuses is an accepted risk](../../../explorations/ideal-architecture/decisions/2026-12-03-a-stored-email-the-kit-refuses-is-an-accepted-risk.md);
  no stage is counted before step 3.

## For step 3

- The sign-in form's `BrowserEmail` and Add person's `EmailField` decode the kit's `Email`. `SignIn.form.test.ts`'s
  parity cases change: `dana@localhost` is refused, and `Dana@Example-Works.TEST` is sent lowered. Add person's
  `dana@localhost` says "Email was not accepted. Check it and try again."
- The stage plan decodes `SIGN_UP` by the kit's rule (`Stage.schema.ts`, beside `AccessEmails`) and stops the deploy
  on an entry that is no email, naming its position; `SignUpSetting` in the Worker decodes the same.
- `AccessEmail` in `Stage.schema.ts` checks with its own pattern today; it becomes the kit's `Email` with the rest.
