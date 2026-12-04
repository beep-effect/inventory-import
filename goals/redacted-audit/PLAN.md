---
type: Plan
title: "redacted-audit, plan"
description: "The steps that make every secret and email a Redacted: the ledger of verdicts, the vendored email schema, the emails, the secret gaps, the paths, the log laws, the sinks outside Effect, and the close."
---

# Plan

[SPEC](SPEC.md) holds the objective and the constraints. The packet was written on 2026-12-03 from a census at
`1fdb0268` (seven read-only readers, one reader of the Effect source and a critic). Step 1 is done; no later step starts until
Benjamin says so.

| # | Step | Built on | Needs first | Proof | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | The ledger: `LEDGER.md`, one line for each of the census's 157 sites and each item of the critic's "Missed", with its verdict (`redact`, `guard`, `leave`, `fix`), the reason or the recorded decision, and the step that carries it. The four sinks outside Effect are read to the end first: Cloudflare's invocation logs and traces, Better Auth's logger on a failed sign-in and sign-up, the deploy workflow's printed plan, browser storage after sign-out. Reads only; Markdown out | the nine [census](census/) files | nothing | every census site number appears once in the ledger, counted; a reader who did not write it re-reads twenty verdicts against the code | done [history](history/2026-12-03-step-1-ledger.md) |
| 2 | The email schema arrives: `bun run beep vendor sync` brings `Email.ts` and `internal/email.ts` into `@beep/schema`, exported as `@beep/schema/Email`. Then the count: every seeded, sample and fixture email, and the shape of the stored ones (the `user` table's lowercased index, what Better Auth already lowercases), decoded by today's rule and by the kit's; the ones that differ are listed and brought to Benjamin by dialog. Nothing in access changes yet | `packages/foundation/modeling/schema/vendor.json`, beep-effect's `Email.ts` | step 1 | `bun run beep vendor check` passes; the kit's own tests run here; the list of emails that decode differently is in `history/`, with Benjamin's answer as a decision file | done [history](history/2026-12-03-step-2-email-schema.md) |
| 3 | Emails are `Redacted` end to end: `AccountEmail` and `SignUpEmail` become names over the kit's `Email`; `EmailToFind`, `SignedInUser`, `SessionState`, `Person`, `TestAccount`, the driver's `AuthEmail`, `Credentials.email` and `NewAccount.email`, and the stack's `AccessEmails` follow. Opened only at the People cell and the account menu, the SQL bind of `PeopleStore`, the add-person sentence and Better Auth's edge. Tests move to `Equal.equals` | the access packages, `packages/drivers/better-auth`, `packages/infra/src/Stage.schema.ts`, `apps/inventory/src/web` | step 2 and Benjamin's answer on it | `AccessOpenApi.test.ts` unchanged; a test logs a session, a person and a failed lookup through the json logger and reads no `@`; People, the account menu and Add person seen in the headless browser showing the email; a second sign-in with the email in capitals signs in | done [history](history/2026-12-03-step-3-emails.md) |
| 4 | The secret gaps: `Credentials.password` and `NewAccount.password` stay `Redacted` to Better Auth's edge; `ResolvedAuth.secret` and the development secret are `Redacted` until the options are built; the OpenRouter key is opened at the request, not into a closure; the CI cache token is `Config.Redacted` from the start; `EnvLine` values are `Redacted`; SF-2's text says `Config.Redacted` and its check reads password, token and key fields too | `packages/drivers/better-auth`, `packages/drivers/openrouter`, `packages/access/web/src/SignIn`, `packages/tooling/tool/cli/src/commands/Ci` and `Infra`, `docs/standards/schema-first.md` | step 1 | each gap's test prints the value's holder and reads `<redacted>`; sign-in and sign-up seen in the headless browser; the SF-2 check fails on a planted `password: S.String` | done [history](history/2026-12-03-step-4-secret-boundaries.md) |
| 5 | Paths: one helper says a path from the repository root, or with `~` outside it; the beep CLI's `RepoError` sites (about 99), the app CLI's `CommandFailed` sites (about 16) and the ontology's Java refusals use it. The private-paths law reads every committed file. The path in `goals/defaults-at-boundaries/VERDICTS.md` goes | `packages/tooling/tool/cli`, `apps/inventory/cli/src/App.service.ts`, `packages/ontology/src/Reason.service.ts`, the private-paths law | step 1; a quiet `main` | a test runs three failing commands under a made-up home folder and reads no absolute path; the law fails on a planted home path in a Markdown file and passes on the tree | done [history](history/2026-12-03-step-5-paths.md) |
| 6 | Logs: the 40 `Effect.log*` sites that pass a whole failure or an unknown object pass a `Cause` or a declared tagged error; the 8 log keys outside the registry join it or go. Then the three laws are turned on: what follows a log message; `annotateLogs` keys from the registry; no `Redacted.value` inside a template literal, `String()`, a log or a span. `docs/laws.md` and `docs/standards/config-and-logs.md` say so | [sinks](census/sinks.md), `packages/foundation/primitive/observability`, `packages/tooling/tool/cli/src/commands/Laws/` | steps 3 and 4 (the third law's allowlist is their openings) | each law has a test with a planted breach; `bun run check` passes; a failed D1 write and a failed model call are logged in a test and the lines read | done [history](history/2026-12-03-step-6-logs.md) |
| 7 | The sinks outside Effect and the browser's spans: the redacted query names are set for the browser's HTTP client too, so search and filters read `REDACTED` on its spans; each of the four sinks gets what its verdict of step 1 says (a logger for Better Auth, the deploy plan's emails kept out of the public log, Cloudflare's logs as found). Saved progress at sign-out is asked of Benjamin, with what the person would lose, and built only on his answer. The standard names the item-key exception | `apps/inventory/src/web` telemetry, `packages/access/host/src/AuthOptions.config.ts`, `.github/workflows/deploy.yml` through its `beep ci` command, `packages/infra/src/Inventory.stack.ts` | step 1 | a browser test serves a search and reads every attribute of every client span; a failed sign-in's console lines are read in a test; a dry-run plan printed in a test names no email | done [history](history/2026-12-03-step-7-sinks.md) |
| 8 | Close: `docs/standards/security.md` and `schema-first.md` state the rules with their checks; the ledger has no open line; every Proof cell re-run by a reader who did not write the step; the closing note | everything above | steps 2 to 7 | `bun run check` passes; the ledger's verdicts counted by kind and matched to merged pull requests | done [history](history/2026-12-03-step-8-verification.md) |

Steps 4, 5 and 7 touch no file of step 3 and can run beside it. Steps 3, 5 and 6 are sweeps: each waits for a quiet
`main` and is one pull request.

## What step 1 found for the later steps

[The ledger](LEDGER.md) has 264 rows: 33 redact, 55 guard, 137 leave, 39 fix. Each later step does what the rows
naming it say. Where a row and a step's cell above differ, the row is right; the differences:

- **Step 2.** The kit's `internal/email.ts` imports only `effect/Schema`, `effect/SchemaTransformation` and
  `./SchemaId.ts`, which this repository's package already has; its `Redacted` carries the label `Email`.
- **Step 3.** Three carriers the cell does not name change with it: the sign-in form's own decode (`BrowserEmail`,
  `EmailField` in `SignIn.form.ts`), `SeededAccount.email` (`TestAccounts.config.ts`) and the D1 row
  `AccountRow.email` (`MemberDirectory.adapter.ts`). The stack's access emails are opened at the policy literal in
  `Inventory.stack.ts`. People's search reads a column's value as text, and a `Redacted` reads as empty, so the
  email is opened at the column's `value`, and the proof adds: People searched by an email in the headless browser
  finds the person. A `RedactedFromValue` field is opaque to the prover: no decide or evolve reads one. No kept
  browser value carries an email, since the JSON codec writes it clear.
- **Step 4.** Also: the development signing secret minted by `db migrate` and the `dev:https` private key
  (`apps/inventory/cli`); `CollectorAddress` refuses userinfo in the address. The CI cache token is read at
  `Ci.task.ts` `given("TOKEN")`. The stage test-account password is not a gap: it is opened once, in the verify
  callback. SF-2 has no law today, only an `rg` line a regex cannot widen (`Credentials.password` is
  `Typed.pipe(...)`); the step builds the check on the schema's fields.
- **Step 5.** `RepoError.make` has 106 call sites in 51 files. A failure sentence that copies `cause.message` from a
  `PlatformError` copies its absolute path (43 sites in the two CLIs, and `InventoryLocal.stack.ts`); the helper
  rewrites or drops it there. `LookupFailed`'s reason (`Session.task.ts`) is covered. Today's private-paths
  pattern over every tracked file finds 32 lines in 20 files, most of them meant (`~/.claude` read by the session
  lookup, the law's own text); five absolute home paths in `explorations/documentation/research/` go with the one
  in `VERDICTS.md`. The widened law needs an allowance for made-up fixtures (`/home/ada`, `/home/someone`) and the
  CI runner's path.
- **Step 6.** The count of 40 is re-counted on that day's `main`: `Models.service.ts` has 8 sites,
  `AddressLimit.service.ts` and `Failures.browser.ts` one each, and the browser sites moved under
  `packages/review/src/`. A tagged error logged whole prints its own fields (`Formatter.formatJson`), so the first
  law also refuses a refusal that has a `reason`, or takes a `Cause` only. The reader's crash logged in
  `Upload.atoms.ts` is logged by its tag. `ai.detail` joins the registry (development-only, by decision). A fourth
  law refuses `reportInput: true`. `laws keys` reads GitHub and 1Password token shapes too, or the standard says it
  does not.
- **Step 7.**
  - Browser spans: one annotation, `HttpApi.RedactedNames` on the Items query in `Catalog.contract.ts`, serves
    client and server; the hand layer in `Observability.layer.ts` can go.
  - Cloudflare: `observability.redactQueryString` is set in both branches of `Inventory.stack.ts` (and the model
    Worker's, with its defaults spelled out), proved in `StackDeclarations.test.ts`. One live invocation log is
    read for a cookie or an email before anything else changes
    ([decision](../../explorations/ideal-architecture/decisions/2026-12-03-cloudflares-invocation-logs-stay-until-one-live-log-is-read.md)).
  - The deploy log: a plain plan prints no props, so nothing leaks today; the step pins "no `--detailed`" in
    `DeployWorkflow.test.ts`, proves the plan with Alchemy's `formatPlanLines`, and reads a failed apply's output.
  - Better Auth: at its default level no line names an email; the one that does is at info. A logger goes in
    `authRules` (so the model Worker gets it), keeps the level, and the proof signs up an existing email.
  - Sign-out erases the 8 kinds the browser keeps and asks first when something is unsent
    ([decision](../../decisions/2026-12-03-sign-out-erases-what-the-browser-kept-and-asks-if-something-is-unsent.md));
    the step first checks whether removing an open import clears its key.

## Benjamin's

- Starting any step.
- Step 2: which emails are accepted, once the count is in front of him.
- Step 5: `goals/defaults-at-boundaries/VERDICTS.md` is a frozen log, and `bun run check` refuses an edit to it. Taking
  the path out needs his exception to that law, asked by dialog when the step starts.
- Step 7: the words of the question sign-out asks when something is unsent; and a preview that deploys, so one live
  invocation log can be read.

## What the census left unchecked

- **Whether a D1 or Better Auth error object carries a bound value** when the storage files log it whole. Step 6
  reads it.
- **The stored emails of a deployed stage** cannot be read from here; step 2 says what it could count and what it
  could not.
- **Which headers Cloudflare's invocation log hides.** Step 7 reads one live log.
- Step 1 settled the rest of this list; each is a row of [the ledger](LEDGER.md).

## Close

[PR #1029](https://github.com/beep-effect/inventory-import/pull/1029) delivered steps 6–8 and passed the hosted
acceptance checks. The [signed-in preview check](history/2026-12-04-signed-in-invocation.md) confirmed that the
Workers invocation masked both the app session cookie and the Cloudflare Access email. Invocation logging stays enabled
under the recorded decision.
