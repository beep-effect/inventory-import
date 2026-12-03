---
type: History
title: "Step 1, the ledger: 264 verdicts, and what the re-read changed"
description: Benjamin's go-ahead for step 1, how the ledger was read, the 30 verdicts a second pair of readers re-read with the five they corrected, the two questions he answered, and each reader's notes for the later steps.
from: goals/redacted-audit
---

# Step 1, 2026-12-03

## The go-ahead

Benjamin chose "Start step 1 now" by dialog on 2026-12-03, after the packet merged (pull request 820). The later
steps wait for his word.

## How it was read

At main `b25e7f48`. Seven readers took one census file each and opened the code each site names; two read the four
sinks outside Effect to the end; one read the critic's list. Each returned a verdict a row. [The ledger](../LEDGER.md)
has 264 rows: the census's 157 numbered sites, one row each (counted a section), and 107 more for items the census
had not checked, the outside sinks and the critic's list.

## The re-read

Two readers who wrote no verdict re-read 30 rows against the code: every fourth row that changes something and
every ninth that leaves it. 25 held. The five that did not, with what the ledger now says:

- **access 14**: Wrong reason. SignIn.route.ts:73-79 is `passwordToVerify: O.some((typed) => passwordToVerify({ stage: O.map(settings.testAccountPassword, Redacted.value), ... }))`. The O.map runs inside the callback, once for each verify call (AuthOptions.config.ts:229-236), right before the constant-time comparison in StagePassword.rules.ts:54. It does not run when the options are built. The secret stays a Redacted from Config.schema(OptionalStagePassword, "TEST_ACCOUNT_PASSWORD") (Auth.config.ts:130) to that call, and it is opened once, where it is used. The rule returns either the repository's public password or the typed text that Better Auth already hands over as a plain string. PLAN step 4 does not list it, which agrees with 'leave'.
- **catalog-review-usage 14**: 'ask' at step 7 is right: the sinks decision and PLAN 'Benjamin's' leave erasing at sign-out to him. StoredFile.value.ts:28-38 holds the file name, size, date and sheet, and the file itself goes to IndexedDB. Keys are per organization and member (SavedProgress.rules.ts:39-40). The correction holds: SavedProgress.hook.ts:46 logs the whole `refused` object, a step 6 site. What is wrong: the verdict has no question for Benjamin and no options, and an 'ask' must carry both.
- **drivers-infra-kernel +6**: The 'where' is off by one. `mayCreateAccount: O.Option<(email: SignUpEmail) => boolean>` is at AuthOptions.config.ts:196; :195 is its doc comment. Auth.config.ts:133 and AuthOptions.config.ts:321 are right. One wording fix: the Worker gets SIGN_UP as a secret_text binding, which arrives as a plain string. It is Redacted on the stack side, but the app reads it in the clear through Config.schema(SignUpSetting), so 'decodes the Redacted binding' overstates it. The verdict (redact, step 3, SignUpEmail by decision) stands.
- **foundation-ontology 6**: The 'where' is wrong and the census was right: the two Effect.annotateLogs({ ...attributes, ... }) calls are at Logging.ts:213 and :216, not :212 and :215. So the correction 'Not stale' is right about the census, but the verdict's own line numbers are not. The rest checks out. Exactly two classes declare attributes: Storage.errors.ts:81 'app.storage.during' (StorageStep) and AccessError.errors.ts:78 'app.not_signed_in.cause' (NotSignedInCause). sinks.md:197 lists both keys among those outside the registry. Guard in step 6 holds.
- **foundation-ontology 18**: Most of the verdict and correction check out: urlState defaults to false (use-data-table.ts:560), only ItemsPage.screen.tsx:701 and PeoplePage.screen.tsx:106 turn it on, People searches its list in the browser, and runWorkerFirst is ['/api/*'] (Inventory.stack.ts:273). But the claim that an address with ?search= does not reach the Worker misses the Referer header. apps/inventory/public/_headers sets 'Referrer-Policy: strict-origin-when-cross-origin' on the HTML shell, so each same-origin /api/* fetch from /people?search=... or /items?search=... sends the full address, query included, as Referer to the Worker. Only API responses get no-referrer (src/server/Security.rules.ts:44). Effect's HttpMiddleware records no Referer, but Cloudflare's invocation logs (row +2) may, and a People search can be an email. Guard in step 7 is still the right verdict. The browser span exposure itself is sinks.md #1, which should carry the 'fix'.

One of the five changed a verdict (access 14, redact to leave); two corrected a line number; one added the Referer
to a correction; one said the storage row lacked its question, which was then asked. The other 234 rows were not
re-read: not verified beyond their first reader.

## Asked and answered

- Browser storage at sign-out (eight rows):
  [sign-out erases it and asks first when something is unsent](../../../decisions/2026-12-03-sign-out-erases-what-the-browser-kept-and-asks-if-something-is-unsent.md).
- Cloudflare's header view (row A2):
  [one live log is read first](../../../explorations/ideal-architecture/decisions/2026-12-03-cloudflares-invocation-logs-stay-until-one-live-log-is-read.md).
- One reader asked whether Cloudflare's logs should go because they keep the Items search in the URL. Another found
  the setting that takes the query out (`redactQueryString`), and the span decision of 2026-11-29 already says typed
  text reaches no trace, so it was not asked: row A1, fix.

## The readers' notes for the later steps

As they wrote them; the plan's "What step 1 found" is the digest.

### access

- Step 4 misses one secret gap: TEST_ACCOUNT_PASSWORD, a deployed stage's real password, is opened when the options are built (packages/access/host/src/SignIn.route.ts:75), and passwordToVerify (StagePassword.rules.ts:43, AuthOptions.config.ts:201) takes plain strings. Step 4's file list should add packages/access/host/src/SignIn.route.ts and packages/access/domain/src/Session/StagePassword.rules.ts.
- Step 3's list leaves out three AccountEmail carriers that change with it: the form's own email decode (packages/access/web/src/SignIn/SignIn.form.ts:73 BrowserEmail, :98 EmailField), SeededAccount.email (packages/access/host/src/TestAccounts.config.ts:126) and MemberDirectory's D1 row AccountRow.email (packages/access/host/src/MemberDirectory.adapter.ts:39). The row schema needs RedactedFromValue (Trap 1).
- PLAN's unchecked item 'What Better Auth's own logger prints' is now read. No logger is set, so Better Auth's default console logger runs at level warn. A failed sign-in prints 'User not found' or 'Invalid password' with no email. The one line with an email (sign-up.mjs:194, an existing email) is at info and is dropped. Step 7's logger must keep that level, or route the line so it never prints the email.
- Census site 23 'possible' Invariant leak at storage.ts:57 does not hold (encode and decode SchemaError text keeps no input). Only the whole-failure log at storage.ts:29 remains, and step 6 covers it.

### apps

- Step 4's list misses two secrets the apps census found: the development BETTER_AUTH_SECRET minted by `db migrate` (apps/inventory/cli/src/commands/Db/Migrate.command.ts:122, opened in withSecret at Migrate.rules.ts:227) and the dev:https TLS private key (apps/inventory/cli/src/commands/Dev/Https.command.ts:87, into ToolRun.env at :91). The plan's 'development secret' reads as the driver's ephemeral one. withSecret builds `BETTER_AUTH_SECRET=${secret}`, so step 6's no-Redacted.value-in-a-template-literal law needs that opening on its allowlist, or the line built another way.
- Step 5: the app CLI's CommandFailed messages also interpolate `cause.message` from a PlatformError, whose text carries the absolute path (node_modules/effect/src/PlatformError.ts:133-136). The path decision leaves a path inside Effect's cause 'seen at Debug or in a pretty-printed cause', not one copied into our own message, so the helper must drop or rewrite cause.message at these ~15 sites. Today apps/inventory/cli/src has 31 CommandFailed.make sites.
- The migrations moved into drizzle-kit folders (86bcd8e5): every census reference to apps/inventory/migrations/0001_init.sql, 0010_draft_rows.sql or 0014_import_batch_rows.sql is now apps/inventory/migrations/<timestamp>_<name>/migration.sql.
- Step 6: check that the 40 counted log sites include apps/inventory/src/web/lib/Failures.browser.ts:28 (DEV `logError("[failure]", error: unknown)`) and apps/inventory/src/server/AddressLimit.service.ts:68 (`failed.cause`); the decision's list names neither.
- The apps census Tension 'Redacted equality is by reference' is wrong (effect-api.md Traps: equal by inner value). Step 3's O.contains at AppSidebar.component.tsx:241 works once the email is normalized before it is wrapped.
- Effect's TracerHeaderFilter defaults to constFalse on server and client and the repository sets none, so no request header reaches a span; apps site 14's header sink and the census 'Not checked' item on it can close with no step.

### catalog-review-usage

- Step 6's first law allows 'a declared tagged error' after a log message, but Formatter.formatJson (node_modules/effect/src/Formatter.ts:310-330) spreads an error's own fields, so a contract refusal logged whole would print its `reason` (file names, SKU, organization name), and a D1Error its driver `cause`. The law should also refuse a refusal with a reason, or only accept a Cause.
- Step 6's law accepts a Cause, but the browser reader crash at packages/catalog/web/src/Upload.atoms.ts:345 is a decoded Cause whose defect message comes from a worker exception (Reader.browser.ts:47) that could quote a cell, and browser Error lines go to /api/otlp when telemetry is on. The law alone does not cover this one; step 6 or 7 should log it by tag.
- Cause.pretty does not print an S.TaggedError's `reason` (internal/effect.ts:361-405 uses message and stack only), which closes the census's 'Not checked' item on orDie of refusals.

### drivers-infra-kernel

- Step 5's scope names the beep CLI, the app CLI and the ontology, but packages/infra/src/InventoryLocal.stack.ts:136 puts the PlatformError's message (with the absolute path) into a ConfigError message that Alchemy prints; step 5 must include it.
- Step 6: ai.detail (packages/drivers/openrouter/src/internal/plan.ts:150) stays by the 2026-11-29 dev-only decision, so it must join the registry, not go, before the annotateLogs law is turned on.
- Step 7, deploy plan: today's CI plan prints no props (LoggingCli shows props only with --detailed, and deploy.yml never passes it), so the fix is a test that pins it, not a code change. Step 3's Redacted AccessEmails would print '(redacted)' under --detailed anyway (node_modules/alchemy/src/Cli/PropertyDiff.ts:136).
- Step 7, Better Auth logger: the default level warn already hides sign-up.mjs:194's email line. A logger the step adds must not raise the level to info or debug, or that line prints an email.
- Step 1 sink 'Alchemy state': the Cloudflare state store encrypts every entry at rest (node_modules/@alchemy.run/cloudflare/src/StateStore/Store.ts:46-58). This settles the census's 'not checked' for the Access emails, the sign-in secret and the minted password.
- Cloudflare invocation logs (Inventory.stack.ts:280 invocationLogs: true) are in this area's code but not in this census file's lists. They are the critic's item and were not read here.

### foundation-ontology

- No law refuses `reportInput: true`. Today the SPEC's trap holds only by review (rg finds 0 uses). Step 6 could add it as a fourth law, or step 8's standard text could state it; site 1's guard rests on it.
- Step 3 should open the email at the People ListTable column's `value`. ListSearch.rules.ts:58 reads the column value through searchTextOf, which turns a Redacted into "" without a word, so People search by email would stop finding anyone. Step 3's proof should include searching People by an email in the headless browser.
- Only 2 error classes declare ErrorReporter.attributes (kernel Storage.errors.ts:81, AccessError.errors.ts:78). Their keys are 2 of the 8 log keys step 6 moves into the registry.
- Cloudflare observability is enabled in both branches of Inventory.stack.ts (and in wrangler.jsonc:37), not only when a collector is set. Step 7's Cloudflare work applies to every deployed stage.
- Census site 9: defectDiagnostics, mapCauseError and mapToError have no source consumer in this repository, only vendored files and their tests.
- The vocabulary's Designation (email/name) could drive a law that a field whose term is designated email is Redacted (site 30). No step of the plan builds it; it is optional for step 8.

### sinks

- Step 5: RepoError.make has 106 call sites in packages/tooling/tool/cli/src today, not 'about 99'.
- Step 6: Models.service.ts has 8 whole-object log sites (257, 330, 433, 464, 648, 684, 705, 723), and AddressLimit.service.ts:68 (failed.cause) is another. The count of 40 should be re-counted on today's main before the law is turned on.
- Step 6: the browser log sites named in sinks.md moved. SavedProgress.hook.ts and HeldDownload.browser.ts are now under packages/review/src/. Draft.atoms.ts:611 is gone, and the nearest is packages/catalog/web/src/Draft/Draft.runtime.ts:559.
- Step 6: only two classes override ErrorReporter.attributes (StorageUnavailable, NotSignedIn), and their keys are among the 8 outside the registry, so no other error class needs reading.
- Step 5: LookupFailed's reason reaches the terminal and CI output through the provenance notes (Pr.task.ts outcomeLines and previewFooter), not the PR body. The helper must cover Session.task.ts:95.
- Step 5: six committed test files hold made-up /home/<name> fixtures. The widened private-paths law needs an allowance for them, or the fixtures must change.
- Step 4: the CI cache token is read at Ci.task.ts:206 (given('TOKEN')), not :99-103 as the census's tension says.
- Step 6/7: RefusalLines.test.ts sends a better-auth.session_token cookie, while the app's cookie is inventory.session_token (cookiePrefix 'inventory'). The test still checks the value is absent, but its cookie name does not match the app's.

### tooling

- Step 5: RepoError.make is now 106 calls in 51 files (PLAN says about 99), and repo.root 335 uses in 86 files.
- Step 7: Alchemy's plain dry-run plan prints no props (LoggingCli.ts:95-160), so the public-log email exposure exists only under --detailed or in the output of a failed apply. The step's proof should pin 'no --detailed in deploy.yml' (test/DeployWorkflow.test.ts already reads the workflows) and read a failed apply's output, not only a dry-run plan.
- Step 4: CollectorAddress (packages/infra/src/Stage.schema.ts:555) accepts userinfo (user:pass@host) in a public GitHub variable. Refusing it is a small addition to the secret gaps.
- `laws keys` (Keys.check.ts:25) covers only sk-or-, sk-ant- and PEM keys. No step widens it to ghp_/github_pat_/ops_ tokens; step 6 or 8 should, or the standard should say it does not.
- fallow.yml:117 puts github.token in a git push URL on the command line of an inline workflow script, and ci.yml:173 is another GH_TOKEN step. Neither is in the tooling census.

### outside-a

- Step 7 says 'Cloudflare's logs as found'. They are not fine as found: Cloudflare keeps the request URL's query string unless `observability.redactQueryString` is true (default false). Step 7 should set it in both branches of the Website's observability in packages/infra/src/Inventory.stack.ts:274-282, and its Proof should add a StackDeclarations.test.ts check (that file already reads `site.Props.observability` at :605-639).
- Step 7 names '.github/workflows/deploy.yml through its beep ci command', but no beep ci command prints the plan: the workflow cats it with inline shell (deploy.yml:96-97, :204-205, :311-312), and the guard after it is `beep infra plan-check`, which echoes nothing. The per-email mask is a new `beep ci` subcommand (commands-only), run once per deploy job (preview, staging, production) before 'Show the plan', covering PREVIEW_ACCESS and SIGN_UP.
- Step 7's Proof 'a dry-run plan printed in a test names no email' can use Alchemy's exported pure renderer `formatPlanLines` (node_modules/alchemy/src/Cli/LoggingCli.ts:91), the same function PlanCheck's test pins, over a plan whose Access application has an include email.
- The model Worker (apps/model/src/ModelWorker.main.ts:69) also has Cloudflare logs and invocation logs on by Alchemy's default (WorkerAsyncBindings.ts:889-895). No census reader listed it, and apps/model has no wrangler.jsonc. Nothing typed reaches its URL today; if step 7 sets redactQueryString there too, it must spell out the default fields, since a given observability prop replaces the default.
- Step 3's list includes the stack's AccessEmails; its opening point is the policy literal at Inventory.stack.ts:290 (not :165, where it is opened today).

### outside-b

- Step 1's item "Better Auth's logger on a failed sign-in and sign-up": at the default level (warn) no line on the sign-in, sign-up, session or rate-limit paths names an email, password, token or user id. The one email line is sign-up.mjs:194, at info. Step 7's proof should add a sign-up with an existing email at level info and read that the email is dropped.
- Step 7 should put the logger in `authRules` (packages/access/host/src/AuthOptions.config.ts), not in `authOptions`. That way the model Worker, which spreads `authRules` into Alchemy's Better Auth (apps/model/src/SignIn.layer.ts:95), gets it too.
- Step 7 watch: setting `logger.level` to warn, error or debug also switches on node_modules/better-auth/dist/api/index.mjs:208-216, which logs the message of every refused APIError (fixed sentences such as the sign-up-closed one). `log` is a synchronous callback outside any fiber, so reaching Effect's logger needs the layer's context captured. The alternative is `disabled: true`, relying on the driver's own "Auth request answered" line (packages/drivers/better-auth/src/BetterAuth.service.ts:233-238).
- The step 7 row and PLAN's "Benjamin's" say "saved progress and assistant prompts". The browser keeps 8 per-person kinds (7 localStorage keys under `progress:v1:<org>:<member>:` and 1 IndexedDB Blob), plus 4 shared localStorage keys and 3 tab sessionStorage keys, which are not sensitive. The question lists them. apps/inventory/src/web uses no browser storage, and sign-in and sign-up form values are held in memory only.
- Step 3 watch: no browser entry holds an email today. If one ever enters a kept value, the JSON codec writes it in clear (effect-api.md Traps), so a kept schema must never carry an email field.
- not read: whether removing an open import (Imports.atoms.ts remove) clears its `import:<id>` progress key. Step 7 should check this before counting what an erase would remove.

### critic

- Step 5: running today's private-paths pattern (PrivatePaths.check.ts:34) over every tracked file finds 32 lines in 20 files, not one. Most are legitimate: `~/.claude` read by SessionSources.service.ts:159-200 and Sources.schema.ts:115,141 and named in PrSession.test.ts:578; the law's own doc text (PrivatePaths.check.ts:3-4, docs/scratchpad.md:91); three goal SPECs naming `~/.claude/CLAUDE.md` (idiom-rules:134, schema-and-unions:185, shape-rules:139); the frozen explorations/ideal-architecture/DECISIONS.md:2707; and a skill README. The widened law should refuse absolute home paths in every committed file and keep the private-folder patterns (`~/.claude`, `.config/Claude`, claude-tmp) for the scratchpad. A `~` path is allowed by the path decision.
- Step 5: the widened absolute-home pattern also hits invented test fixtures (packages/infra/test/LocalWorkerName.test.ts:19-20 /home/ada/; Hook.test.ts:250, PushHook.test.ts:127 /home/someone/) and the CI runner path /home/runner/ in goals/redacted-audit/census/tooling.md:45. SPEC says the census files are not edited, so the law needs an allowance for /home/runner and for fixtures, or the fixtures must build the path at run time.
- Step 5: besides VERDICTS.md:2090, five more absolute home paths were committed after 1fdb0268 in explorations/documentation/research/02, 05 and 06 (ledger row +1). They are not frozen.
- Step 5: the CLI failure sentences also interpolate `${cause.message}` (14 CommandFailed messages in apps/inventory/cli/src, 43 `${cause.message}`/`${error.message}` sites across the app CLI and the beep CLI). A PlatformError's message embeds the absolute path (PlatformError.ts:133-136), so the helper alone does not take the path out of the line. The decision leaves a path inside the cause, but these copy it into our own message.
- Step 4: SF-2 has no law. Its check is the rg line in docs/standards/schema-first.md:80-81, so 'the SF-2 check fails on a planted password: S.String' needs a check to be built. A regex cannot do it: Credentials.password and NewAccount.password are `Typed.pipe(...)` through `const Typed = S.String` (BetterAuthClient.schema.ts:22). `apiKey: S.String.pipe(S.Redacted, ...)` (OpenRouter.config.ts:58) would be a false hit. A bare `key` name hits about 20 non-secret fields (export keys, row keys, PlanChanges, Patches). TestAccountsOffer.password (packages/access/contract/src/Session/values/TestAccountsOffer.value.ts:22) is S.String by design (the public local password), so it needs a recorded exception or a Redacted. Match on the decoded type (an AST law), name secret fields precisely (password, token, secret, apiKey, privateKey, email), and leave bare `key` out.
- Step 7: the browser-span fix is one annotation. `.annotate(HttpApi.RedactedNames, { query: typedItemQueryParams })` on Catalog.contract.ts:416 is applied by HttpApiClient on the client (HttpApiClient.ts:526, :619, :644-651) and by HttpApiBuilder on the server (:971, :1063-1066). The hand layer RedactedParams in apps/inventory/src/server/Observability.layer.ts:20-23 can then go, and config-and-logs.md:100-104 must be reworded to match. RedactedNames is @stability unstable.
- Step 3: settled by reading the library. A RedactedFromValue field in a domain event or command is stored as the clear string by toCodecJson and passes the kernel's JSON-form check (internal.ts:107-116). The prover sees it as Opaque (Symbolic.ts:704), so decide/evolve may carry it but must never read, compare or open it, or the proof fails. Today no domain schema holds an email, so step 3 touches no aggregate.
- Step 2: the kit's internal/email.ts imports only effect/Schema, effect/SchemaTransformation and ./SchemaId.ts. This repository's schema package already has src/internal/SchemaId.ts, so the import into a Worker should be clean (read, not compiled). The Redacted carries the label 'Email' (internal/email.ts:119), so it prints `<redacted:Email>`.
- Step 6: correct Logging.ts:192-195. Cause.pretty prints a defect's message as well as its tag and stack, so 'safe by construction' holds only while a defect's message carries no value.
- Step 1: the census's line numbers drifted with the move to b25e7f48 (wrangler.jsonc:33 is now :37, Inventory.stack.ts Access include :289-290, storage.ts :28-30 and :56, the CLI's Migrate :116 and Reset :35, App.service.ts:112). The ledger should cite today's lines.

