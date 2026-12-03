---
type: History
title: "Step 3, emails are Redacted end to end: where they are opened, and what holds it"
description: The access context's email names made names over the kit's Email, every carrier following, the openings that remain with their lines, the SIGN_UP list read by one splitter at the deploy and in the Worker, the API document pinned unchanged, the proofs (a JSON log with no address in it, a sign-in in capitals, the People search), and what was not checked.
from: goals/redacted-audit
---

# Step 3, 2026-12-03

## Asked and answered

Benjamin answered four questions by dialog before the step was built, each the recommendation:

- [Sign-up refuses an email the kit refuses, even when open](../../../explorations/ideal-architecture/decisions/2026-12-03-sign-up-refuses-an-email-the-kit-refuses-even-when-open.md).
- [The accepted stored-email risk reaches the People list](../../../explorations/ideal-architecture/decisions/2026-12-03-the-accepted-email-risk-reaches-the-people-list.md),
  and stays accepted.
- [The add-person sentence names the email, as a listed opening](../../../explorations/ideal-architecture/decisions/2026-12-03-the-add-person-sentence-names-the-email-as-a-listed-opening.md).
- [A sign-up list holds only emails, or a lone open or closed](../../../explorations/ideal-architecture/decisions/2026-12-03-a-sign-up-list-holds-only-emails-or-one-open-or-closed.md).

## What was built

`AccountEmail`, `SignUpEmail` and `EmailToFind` are now names over the kit's `Email` (`@beep/schema/Email`:
`S.RedactedFromValue` over the kit's trimmed, lower-cased RFC check, label `Email`). Each keeps its identifier,
derived from its package's `$I`, and each has a generator of its own, since the kit's checks cannot steer one
(`packages/access/contract/src/internal/email.ts`, and the same shape in `SignUpEmail.value.ts` and the driver's
`AuthEmail`). Every carrier follows by type: `SignedInUser`, `SessionState`, `Person`, `TestAccount`, the seeded
accounts and `AccountRow` (D1 rows decoded through `AccountEmail`), the driver's `AuthEmail` and `AuthSession`,
`Credentials.email`, `NewAccount.email`, the sign-in form's email box (`TypedEmail`, which replaced `BrowserEmail`),
Add person's box, `SignUpRule` and `SignUpSetting`, `Stage.schema`'s `AccessEmail` and `AccessEmails`, and the model
app's `AuthSession`. The in-memory twin lost its separate `emailKey`: the email is the key, compared by
`Equal.equals`.

The wire, the D1 columns and the OpenAPI document are unchanged. `AccessOpenApi.test.ts` pins the two email
components and every field named `email`; it was written from the document before the change (its own commit, "test(access): pin
the API document's email components and fields", 15 tests) and passes unchanged after it.

## The openings

Every place an email's text is read out of its `Redacted`, as the brief allows them:

| Where | Line | Why |
| --- | --- | --- |
| The People list's email cell | `packages/access/web/src/People/PeopleTable.component.tsx:66` | shown to the admin |
| The People column's search `value` and hover `title` | `packages/access/web/src/People/PeopleTable.atoms.ts:55`, `:57` | the list's search reads the value |
| The account menu | `apps/inventory/src/web/components/app/AppSidebar.component.tsx:263` | the signed-in person's own email |
| The SQL bind of PeopleStore | `packages/access/host/src/PeopleStore.adapter.ts:81` (encoding the `Request` hands the SQL the text) | `lower(email) = ?` |
| The add-person sentence `noAccount` | `packages/access/domain/src/People/AddPerson.rules.ts:25` | the recorded exception: it names the address the admin typed |
| Better Auth's edge, the browser client | `packages/drivers/better-auth/src/BetterAuthClient.service.ts:111`, `:120` | sign-in and sign-up hand Better Auth text |
| Better Auth's edge, the sign-up hook | `packages/access/host/src/AuthOptions.config.ts:318-320` | reads Better Auth's `user.email` (text) and decodes it by the kit's rule; nothing Redacted is opened |
| The preview's Access policy | `packages/infra/src/Inventory.stack.ts:299` | Cloudflare's policy takes the addresses |
| The seeds writer | `apps/inventory/cli/src/commands/Db/Accounts.rules.ts:42` | the `INSERT` it writes |
| The sign-in page's one-click test-account buttons | `packages/access/web/src/SignIn/SignIn.screen.tsx:253` | the key, the pressed state and the box's value |

No `String()` and no template literal opens an email anywhere else in source. Tests open both sides to compare, or
compare with `Equal.equals` (`assertEquals`); `deepStrictEqual`, `toEqual`, `assertSome` and `TestSchema.Asserts`
compare two `Redacted` as equal whatever they hold, so every such comparison of an email was moved off them.

## The forms

- Sign-in keeps its one sentence for any email the kit refuses (`emailRefused`, `sayRequestIssue`); Add person keeps
  "Email was not accepted. Check it and try again."; an empty box says the missing sentence and stops there.
- `dana@localhost` is refused at both boxes (the browser's `type="email"` took it; the server's rule does not), and
  capitals are lowered before anything is sent (`Dana@Example-Works.TEST` is sent as `dana@example-works.test`).
- The "parity with the browser" blocks of `SignIn.form.test.ts` are now "the sign-in form's boxes, the email read by
  the kit's rule" and the same for sign-up; the count of examples sent went from six to five (`dana@localhost`).

## SIGN_UP

One splitter, `@beep/schema/Words` (a local file of the vendored schema package: the text lower-cased and split at
every run of commas and white space, `/[\s,]+/`, empty words dropped), is read by both sides. The deploy's stage plan
(`signUpListFor`, `packages/infra/src/StagePlan.rules.ts`; `strayEntryOf`, `packages/infra/src/Stage.schema.ts:663`)
stops on any word, other than a lone `open` or `closed`, that the kit's `Email` refuses, and says "Production's
sign-up list has an entry that is not an email: entry 2 of SIGN_UP." (counted from 1, never the address). The
Worker's `SignUpSetting` (`packages/access/domain/src/Session/values/SignUpSetting.value.ts`) reads the same words
and refuses the same lists: every word but a lone `open` or `closed` decodes as a `SignUpEmail`. Before, a mistyped
setting (`opne`, `true`, `open,open`) closed sign-up; now the Worker refuses it, as the deploy does, so it never
ships. The sign-up hook decodes Better Auth's email by the kit's rule whatever SIGN_UP says, and refuses one it
does not read with "Email was not accepted. Check it and try again." (The deploy side is its own commit, "feat(infra): stop a deploy whose SIGN_UP has an entry that is not an
email".)

## What was checked

- The API document pin: 15 tests, passed before and after the contract change.
- `packages/access/host/test/EmailsUnlogged.test.ts`: a session, a person and a lookup that failed (the D1 store
  with the database down, its own Warn line among them) logged through `Logger.formatJson`; the planted
  `Zelda.Quill-7731@Example-Works.test` is absent raw, lower-cased and case-insensitively, and `<redacted:Email>` is
  present. Checked that it fails when the address is logged.
- A second sign-in in capitals: `packages/drivers/better-auth/test/BetterAuthClient.slow.test.ts` signs up Dana,
  then signs in from a fresh browser with `" DANA@Example-Works.TEST "` and gets the same account. Passed.
- The People search: `packages/access/web/test/People/People.test.ts` reads the email column's `value` and `title`
  for a person with and without an email and filters the rows by a part of the address. Passed. The app's
  `People.slow.test.ts` finds Sam, stored as `Sam@Example.test`, by `sam@example.test`, and now reads his email back
  lower-cased. Passed.
- The memory twin finds `" sam@EXAMPLE.test "` by `Equal.equals` and no other address does
  (`Memory.property.test.ts`). The hook refuses `dana@ab-.test`, `dana@localhost`, an empty and a spaced value whether
  sign-up is open or invited (`AuthOptions.test.ts`). The domain's `SignUp.test.ts` refuses the same lists the infra
  tests stop on.
- Each package's `check` (type-check) and its tests, run alone: access contract 82, domain 86, host 86 (slow
  included), web 230, driver 95 (slow included), model app's sign-in slow test 5, inventory app's People slow test 1.
- `bun run check:changed` before each commit. Before the email commit ("feat(access): hold every email Redacted"): 173 of 174 tasks passed; the
  one that failed was `@beep/repo-cli`'s tests, on `Startup`, `DeployWorkflow` and `SchemaIdiomsCommand`, which are
  sensitive to load on this guest and passed when run alone (3 files, 16 tests). The first run had also caught six
  law breaks in the new tests (an `Equal` alias, a named struct, an `Effect.gen` test body, an added
  `Result.isFailure` assert, a file's format); each was fixed before the commit.

## What was not checked

- Nothing was looked at in a browser: the orchestrator runs the headless look.
- A deployed Worker with a SIGN_UP that holds a stray word was not started; the refusal is shown by the schema's
  tests only.
- Whether a real D1 error quotes a bound email stays step 6's read (ledger row +2); the proof test's failing database
  is a stand-in whose error holds no parameter.
- An email stored with capitals (an account made before Better Auth lower-cased, or a row written by hand) now reads
  lower-cased on the People list and in the account menu; no stored copy was counted for one.

## Ledger rows that were wrong or incomplete

- Row 3 (SIGN_UP): the parity the brief asked for cannot be one test across infra and the access domain: infra may
  import only the foundation, and the app's tests may import only infra's `InventoryDev`. It is held instead by one
  splitter in the foundation (`@beep/schema/Words`), the same kit rule, and the same lone-word rule on both sides,
  each side tested on the same lists.
- Row 9: the form's email box is `TypedEmail` now, decoded to `EmailToFind`; `BrowserEmail` is gone.
- Row 1 and row 4: the add-person sentence opens the email at `AddPerson.rules.ts:25` (the ledger said `:22`), and
  the SQL bind is at `PeopleStore.adapter.ts:81` (the ledger said `:80`).
- Not in the ledger: the vendor check called the drift test that `encoded:write` generates in `@beep/schema`
  (`test/Encoded.types.test.ts`) a stray file once `Words` gave the package a written-out `Encoded`. The check now
  names that one generated file as no stray, with a test.

## The review

A reviewer who wrote none of it read the branch against the task, the decisions and the traps. It found no email
opened outside the listed places, no `===`, `String()` or template use of an email, no `reportInput`, and no kept
browser value holding an email. It found four defects, each fixed on the branch:

- A staging list with a stray entry sent the person to production's 1Password field; the stack never writes staging's
  `SIGN_UP`. The sentence now sends any stage but production to its own GitHub environment's secret, with a test.
- `.dev.vars.example`, `Auth.config.ts` and `docs/auth.md` still said a value other than `open` keeps sign-up closed.
  They now say any other word makes the Worker refuse its settings, so every sign-in fails.
- Two assertions still compared emails vacuously: `assertSome` in `Session.storedKeys.test.ts` (now `assertEquals`)
  and the model Worker's two `toEqual` on whole sessions (the email is now also compared opened).
- This file named commits by hashes a rebase had changed; it names them by subject now.
