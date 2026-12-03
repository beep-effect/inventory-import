---
type: Plan
title: "redacted-audit, plan"
description: "The steps that make every secret and email a Redacted: the ledger of verdicts, the vendored email schema, the emails, the secret gaps, the paths, the log laws, the sinks outside Effect, and the close."
from: explorations/ideal-architecture
---

# Plan

[SPEC](SPEC.md) holds the objective and the constraints. The packet was written on 2026-12-03 from a census at
`1fdb0268` (seven read-only readers, one reader of the Effect source and a critic). No step is built yet, and none
starts until Benjamin says so.

| # | Step | Built on | Needs first | Proof | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | The ledger: `LEDGER.md`, one line for each of the census's 157 sites and each item of the critic's "Missed", with its verdict (`redact`, `guard`, `leave`, `fix`), the reason or the recorded decision, and the step that carries it. The four sinks outside Effect are read to the end first: Cloudflare's invocation logs and traces, Better Auth's logger on a failed sign-in and sign-up, the deploy workflow's printed plan, browser storage after sign-out. Reads only; Markdown out | the nine [census](census/) files | nothing | every census site number appears once in the ledger, counted; a reader who did not write it re-reads twenty verdicts against the code | todo |
| 2 | The email schema arrives: `bun run beep vendor sync` brings `Email.ts` and `internal/email.ts` into `@beep/schema`, exported as `@beep/schema/Email`. Then the count: every seeded, sample and fixture email, and the shape of the stored ones (the `user` table's lowercased index, what Better Auth already lowercases), decoded by today's rule and by the kit's; the ones that differ are listed and brought to Benjamin by dialog. Nothing in access changes yet | `packages/foundation/modeling/schema/vendor.json`, beep-effect's `Email.ts` | step 1 | `bun run beep vendor check` passes; the kit's own tests run here; the list of emails that decode differently is in `history/`, with Benjamin's answer as a decision file | todo |
| 3 | Emails are `Redacted` end to end: `AccountEmail` and `SignUpEmail` become names over the kit's `Email`; `EmailToFind`, `SignedInUser`, `SessionState`, `Person`, `TestAccount`, the driver's `AuthEmail`, `Credentials.email` and `NewAccount.email`, and the stack's `AccessEmails` follow. Opened only at the People cell and the account menu, the SQL bind of `PeopleStore`, the add-person sentence and Better Auth's edge. Tests move to `Equal.equals` | the access packages, `packages/drivers/better-auth`, `packages/infra/src/Stage.schema.ts`, `apps/inventory/src/web` | step 2 and Benjamin's answer on it | `AccessOpenApi.test.ts` unchanged; a test logs a session, a person and a failed lookup through the json logger and reads no `@`; People, the account menu and Add person seen in the headless browser showing the email; a second sign-in with the email in capitals signs in | todo |
| 4 | The secret gaps: `Credentials.password` and `NewAccount.password` stay `Redacted` to Better Auth's edge; `ResolvedAuth.secret` and the development secret are `Redacted` until the options are built; the OpenRouter key is opened at the request, not into a closure; the CI cache token is `Config.Redacted` from the start; `EnvLine` values are `Redacted`; SF-2's text says `Config.Redacted` and its check reads password, token and key fields too | `packages/drivers/better-auth`, `packages/drivers/openrouter`, `packages/access/web/src/SignIn`, `packages/tooling/tool/cli/src/commands/Ci` and `Infra`, `docs/standards/schema-first.md` | step 1 | each gap's test prints the value's holder and reads `<redacted>`; sign-in and sign-up seen in the headless browser; the SF-2 check fails on a planted `password: S.String` | todo |
| 5 | Paths: one helper says a path from the repository root, or with `~` outside it; the beep CLI's `RepoError` sites (about 99), the app CLI's `CommandFailed` sites (about 16) and the ontology's Java refusals use it. The private-paths law reads every committed file. The path in `goals/defaults-at-boundaries/VERDICTS.md` goes | `packages/tooling/tool/cli`, `apps/inventory/cli/src/App.service.ts`, `packages/ontology/src/Reason.service.ts`, the private-paths law | step 1; a quiet `main` | a test runs three failing commands under a made-up home folder and reads no absolute path; the law fails on a planted home path in a Markdown file and passes on the tree | todo |
| 6 | Logs: the 40 `Effect.log*` sites that pass a whole failure or an unknown object pass a `Cause` or a declared tagged error; the 8 log keys outside the registry join it or go. Then the three laws are turned on: what follows a log message; `annotateLogs` keys from the registry; no `Redacted.value` inside a template literal, `String()`, a log or a span. `docs/laws.md` and `docs/standards/config-and-logs.md` say so | [sinks](census/sinks.md), `packages/foundation/primitive/observability`, `packages/tooling/tool/cli/src/commands/Laws/` | steps 3 and 4 (the third law's allowlist is their openings) | each law has a test with a planted breach; `bun run check` passes; a failed D1 write and a failed model call are logged in a test and the lines read | todo |
| 7 | The sinks outside Effect and the browser's spans: the redacted query names are set for the browser's HTTP client too, so search and filters read `REDACTED` on its spans; each of the four sinks gets what its verdict of step 1 says (a logger for Better Auth, the deploy plan's emails kept out of the public log, Cloudflare's logs as found). Saved progress at sign-out is asked of Benjamin, with what the person would lose, and built only on his answer. The standard names the item-key exception | `apps/inventory/src/web` telemetry, `packages/access/host/src/AuthOptions.config.ts`, `.github/workflows/deploy.yml` through its `beep ci` command, `packages/infra/src/Inventory.stack.ts` | step 1 | a browser test serves a search and reads every attribute of every client span; a failed sign-in's console lines are read in a test; a dry-run plan printed in a test names no email | todo |
| 8 | Close: `docs/standards/security.md` and `schema-first.md` state the rules with their checks; the ledger has no open line; every Proof cell re-run by a reader who did not write the step; the closing note | everything above | steps 2 to 7 | `bun run check` passes; the ledger's verdicts counted by kind and matched to merged pull requests | todo |

Steps 4, 5 and 7 touch no file of step 3 and can run beside it. Steps 3, 5 and 6 are sweeps: each waits for a quiet
`main` and is one pull request.

## Benjamin's

- Starting any step.
- Step 2: which emails are accepted, once the count is in front of him.
- Step 5: `goals/defaults-at-boundaries/VERDICTS.md` is a frozen log, and `bun run check` refuses an edit to it. Taking
  the path out needs his exception to that law, asked by dialog when the step starts.
- Step 7: whether saved progress and assistant prompts are erased at sign-out.

## What the census left unchecked

- **Whether `@alchemy.run/domain`'s prover and event codecs accept a field made with `S.RedactedFromValue`.** No
  email sits in an event today; step 3 checks before it adds one to anything the prover reads.
- **Whether a D1 or Better Auth error object carries a bound value** when the storage files log it whole. Step 6
  reads it.
- **What Better Auth's own logger prints** on a failed sign-in or sign-up. Step 1 reads it.
- **Whether one email of the preview's access list is masked** in the public Actions log when the plan is printed;
  GitHub masks a secret only as the whole string. Step 1 reads it.
- **What Cloudflare's invocation logs keep** of a request (the URL with its query, headers). Step 1 reads it.
- **The stored emails of a deployed stage** cannot be read from here; step 2 says what it could count and what it
  could not.
- **Whether the kit's `Email` carries a label**, and whether its internal file imports cleanly into a Worker (the
  `LiteralKit` patch in `vendor.json` was needed for that reason). Step 2 reads it.
- The readers capped their lists at 45 sites an area; each file's "Not checked" says what it dropped, and step 1
  reads those too.
