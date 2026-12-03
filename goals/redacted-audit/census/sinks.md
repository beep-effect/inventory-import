---
type: Reference
title: "Sensitive values: the sinks, repository-wide"
description: "What the 2026-12-03 census read in the sinks, repository-wide: each sensitive value, where it is declared, who needs it clear and where it could leave as text. A reader's report, not yet a verdict."
about: goals/redacted-audit
---

# Sensitive values: the sinks, repository-wide

Read on 2026-12-03 at main `1fdb0268` by one reader of the census run; a claim marked as a leak was traced by
that reader, and [the critic](critic.md) re-read some. Nothing here is a verdict.

Scope as the reader stated it: Sinks, repository-wide (apps/ and packages/, src and test): logs, log annotations, span attributes and the span-key registry, ErrorReporter, error payloads, Activity records, the browser's defect report and OTLP export, HTTP error bodies, CLI output, test snapshots

Counts: Sink census (non-test code). Effect.log*: 115 calls in 55 files; 40 outside tooling pass a failure or object after the message. Effect.annotateLogs: 24 in 22 files. Span helpers (Span.before/after/note/under/line): 56 calls, keys typed by SpanKey (49 keys in packages/foundation/primitive/observability/src/Keys.vocab.ts:27-93). Raw console.*: none in shipping code apart from the browser's quietConsole logger (Failures.layer.ts:90-91); the other ~450 matches are JSDoc examples or tests. Console.log/error via effect/Console: about 42, all in CLIs (tooling, apps/inventory/cli, ontology). S.TaggedError classes: 196 matches in 113 files. JSON.stringify: 4, none on runtime values. Test snapshots (toMatchSnapshot or toMatchInlineSnapshot): 0. Redacted already: 11 declaration sites, 5 Redacted.value unwraps. Sites by kind: typed-text 2 (1 statically traced, browser search URL), file-content 2 (SKU in library spans: traced; fileName in Activity: by design), email 1 group (no leak found), password 1 group (no leak found), name 1 group (Activity, by design), secret 1 (env lines), token 1 (guarded), ip-ua 1 (by design), person-id 1 (by design), os-path 1 group (CLI output), other 2 (whole-failure log arguments; provider text in development).

## Already redacted

- apps/inventory/src/server/Settings.config.ts:51 OpenRouter key: S.String.pipe(S.Redacted, S.Option); :133 OTEL_EXPORTER_OTLP_HEADERS is Config.Redacted, unwrapped only at apps/inventory/src/server/Telemetry.layer.ts:134 as the exporter's header
- packages/access/host/src/Auth.config.ts:75-82 SigningSecret and OptionalStagePassword: S.Redacted over the setting (BETTER_AUTH_SECRET, TEST_ACCOUNT_PASSWORD)
- packages/drivers/better-auth/src/BetterAuth.config.ts:68 and BetterAuth.schema.ts:254 secret: S.Redacted; unwrapped at BetterAuth.service.ts:178 into ResolvedAuth.secret: string (BetterAuth.service.ts:61) and handed to betterAuth()
- packages/drivers/openrouter/src/OpenRouter.schema.ts:151 apiKey: S.Redacted(S.String); OpenRouter.config.ts:59-62; unwrapped at OpenRouter.service.ts:97 for the request
- apps/model/src/SignIn.layer.ts:58 Config.Redacted(secretBinding); apps/model/src/Telemetry.layer.ts:52 collector authorization S.Redacted
- packages/infra/src/internal/deployment.ts:39 secretOf and :53 redactedTextOf (Config.Redacted; SIGN_UP invited emails bound as secret_text, decision 2026-11-30); OpReferences.stack.ts:128; Inventory.stack.ts:313 re-wraps the header in Redacted.make
- packages/access/web/src/SignIn/SignIn.form.ts:102,104 PasswordField / NewPasswordField = S.RedactedFromValue(...); unwrapped at :120 and :145 into Credentials/NewAccount (plain strings)
- packages/tooling/tool/cli/src/commands/Ci/Ci.schema.ts:38 RunnerLine Secret value S.Redacted, :212 cache token S.Redacted; Runner.service.ts:56 writes Redacted.value to GITHUB_ENV, :62 prints '<redacted>' on a workstation
- packages/tooling/tool/cli/src/commands/Infra/InfraSetup.task.ts:289 Config.Redacted(name)
- Effect defaults: Headers.CurrentRedactedNames (authorization, cookie, set-cookie, x-api-key) redact request/response headers on spans and HttpClient errors (node_modules/effect/src/http/Headers.ts:724-731)
- apps/inventory/src/server/Observability.layer.ts:20-22 RedactedParams adds typedItemQueryParams (search, filters; packages/catalog/contract/src/Catalog.contract.ts:338) to UrlParams.CurrentRedactedNames, on the SERVER runtime only

## Sites

### 1. Items search and filter text (ItemQueryParams.search / filters) on the BROWSER's HttpClient span

- Kind: typed-text
- Declared at: packages/catalog/contract/src/Catalog.contract.ts:338 (typedItemQueryParams), endpoint :416
- Held as: plain S.String query parameters; redacted by name on the server only
- Consumers: browser Api client apps/inventory/src/web/lib/Api.runtime.ts:66 (HttpApiClient over FetchHttpClient from Telemetry.layer.ts:60, comment at Api.runtime.ts:35 'keep the API runtime's HTTP client and tracing'); server ItemStore.adapter.ts:650-663
- Needs the clear value: sent to the server as the query, compared in D1 search (ItemStore.adapter.ts)
- Sinks: Effect's client span writes url.full and url.query redacted only by the fiber's UrlParams.CurrentRedactedNames (node_modules/effect/src/http/internal/tracing.ts:25-27). The browser never sets CurrentRedactedNames (rg finds it only in apps/inventory/src/server/Observability.layer.ts). After sendTraceContext (apps/inventory/src/web/lib/TraceContext.layer.ts:30-39) the browser's spans go through OtlpTracer (apps/inventory/src/web/lib/Otlp.layer.ts:46) to /otlp, forwarded by the server (apps/inventory/src/server/Telemetry.layer.ts:368) to the collector. The server test apps/inventory/test/server/RequestTelemetry.test.ts:240-271 covers the server span only
- Reader's suggestion: Install the same RedactedParams layer in the browser runtime (Telemetry.layer.ts), and extend RequestTelemetry's check to the browser's exported spans. Static trace only, not run; it applies whenever browser telemetry is on
- Cost: small: one Layer.succeed in the browser runtime plus a test

### 2. SKU from the imported file inside the Item aggregate id (itemKeyOf = `${organizationId}/${sku}`)

- Kind: file-content; traced leak
- Declared at: packages/catalog/domain/src/Item/ItemText.schema.ts:79; Item.aggregate.ts:62 id: S.String
- Held as: plain S.String id
- Consumers: every Item command through @alchemy.run/domain
- Needs the clear value: it is the aggregate key: decides one item per SKU, stored, compared
- Sinks: node_modules/@alchemy.run/domain/src/Kernel.ts:1618-1625 base = { domain.id: String(input.id), domain.stream: `Item/${id}` }, written as span attributes (:1723-1725 withSpan attributes: base) and on every log line (Effect.annotateLogs(base)); Model.ts:812-816 projection spans carry domain.key. These keys are outside SpanKey and outside span-keys:check (library code)
- Reader's suggestion: Decide whether a SKU counts as sensitive. If it does, the id must be a surrogate (hash or uuid) rather than the SKU text; Redacted cannot wrap a library's aggregate key
- Cost: large: changes the aggregate identity and every stored stream name

### 3. client.address and user_agent.original on the server's HTTP span

- Kind: ip-ua; traced leak
- Declared at: Effect HttpMiddleware tracer (library); policy in docs/standards/config-and-logs.md:103 'The client's address and user agent stay.'
- Held as: library-written span attributes
- Consumers: apps/inventory/src/server/AddressLimit.service.ts (counts requests by address; its logs at :68 and :135 hold no address)
- Needs the clear value: the address limit compares addresses
- Sinks: every server request span exported to the collector (Telemetry.layer.ts); not in logs (HttpMiddleware.logger strips search and logs path only, node_modules/effect/src/http/HttpMiddleware.ts ~234-246)
- Reader's suggestion: This is a recorded choice. Ask Benjamin whether it stands; if not, use a span attribute filter in the exporter
- Cost: small if he reverses it

### 4. actor.id / organization.id / agent.name on every span and log line in a request

- Kind: person-id; traced leak
- Declared at: packages/kernel/src/Member.schema.ts:165-167; packages/kernel/src/AgentRun.schema.ts:56; packages/access/host/src/SessionIdentity.adapter.ts:63-72; apps/model/src/Session.layer.ts:80-91
- Held as: MemberId / OrganizationId brands (ids, not names)
- Consumers: Span.under + Effect.annotateLogs on every request; ErrorReporter lines (packages/foundation/primitive/observability/src/Logging.ts:213-216)
- Needs the clear value: the standard requires who acted on each line (config-and-logs.md:40)
- Sinks: all server logs and spans, by design
- Reader's suggestion: Keep as is: the standard allows ids and forbids names and emails
- Cost: none

### 5. AccountEmail / SignUpEmail / AuthEmail / Credentials.email / NewAccount.email

- Kind: email
- Declared at: packages/access/contract/src/values/AccountEmail.value.ts:19; packages/access/domain/src/Session/values/SignUpEmail.value.ts:16; packages/drivers/better-auth/src/BetterAuth.schema.ts:89,117; packages/drivers/better-auth/src/BetterAuthClient.schema.ts:32,57
- Held as: branded S.String (AccountEmail, SignUpEmail, AuthEmail); plain S.String in Credentials/NewAccount
- Consumers: AccountEmail 27 files/93 uses; SignUpEmail 5/31; AuthEmail 5/19; Credentials 12/39; NewAccount 7/20
- Needs the clear value: sent to Better Auth and stored in D1 user table; compared (PeopleStore.adapter.ts:80 lower(email) lookup, SignUp.rules mayCreateAccount); shown in the account menu (BetterAuth.schema.ts:117, SessionView.value.ts:26); echoed to the admin in AddPerson.rules.ts:22 `Nobody has signed up with ${email} yet.` (an AddPersonProblem success value, HTTP body to the admin who typed it)
- Sinks: No log, span or error-payload sink found today. Latent: AddPerson.rules.ts:22 template literal; SIGN_UP invited list decodes to a plain SignUpEmail array (SignUpRule.value.ts:41) inside AuthSettings; the only email-bearing structs logged would print it via the pretty/json logger (none logged today)
- Reader's suggestion: Make AccountEmail/SignUpEmail Redacted in the domain and take the clear value out only at the Better Auth, D1, and browser-contract edges (S.RedactedFromValue at the contract). A law: no Redacted.value inside a template literal except in a file of the person-facing words
- Cost: large: 27+ files, the HTTP contract and Better Auth adapter take plain strings

### 6. Credentials.password / NewAccount.password; TestAccountsOffer.password; testAccountPassword

- Kind: password
- Declared at: packages/drivers/better-auth/src/BetterAuthClient.schema.ts:33,58 (Typed = S.String, description 'never logged'); packages/access/contract/src/Session/values/TestAccountsOffer.value.ts:22; packages/access/host/src/TestAccounts.config.ts:31
- Held as: plain S.String after Redacted.value (SignIn.form.ts:120,145); test password a plain string constant (in README by design)
- Consumers: Credentials 12 files; signIn/signUp through Better Auth client; Session.browser.ts:191-215 signInAs; SignedIn.component.tsx:80-86 (dev)
- Needs the clear value: sent to Better Auth over HTTPS
- Sinks: none found. Logs at Session.browser.ts:197,211 and SignedIn.component.tsx:85 log the BetterAuthRefused failure (status, code, provider sentence), not the credentials
- Reader's suggestion: Keep password as S.Redacted in Credentials/NewAccount up to the Better Auth client call, so a logged Credentials prints '<redacted>'
- Cost: small: 2 schemas and 2 unwrap sites

### 7. DisplayName (member and organization names) in Activity and people-audit text

- Kind: name
- Declared at: packages/kernel/src/Text.schema.ts:21; Activity.actorName packages/kernel/src/Activity.schema.ts:62; detail :75
- Held as: branded S.String
- Consumers: DisplayName 49 files/173 uses; actorName 73 files/156 uses
- Needs the clear value: shown on the Activity screen and stored in D1 (Activity, importUpload.actorName at packages/catalog/host/src/internal/importUploads.ts:103)
- Sinks: Activity records in D1: peopleAudit.ts:86-88 builds detail `${name} as ${role}`; AddPerson.rules.ts:37-40 names in problem sentences (HTTP body). Not in logs or spans: SpanKey has no name key (Keys.vocab.ts:28-35 'never a name or an email')
- Reader's suggestion: Records and screens need it. Redacted only helps if names are kept out of logs by type, and the registry already does that for spans
- Cost: medium

### 8. fileName of the imported file

- Kind: file-content
- Declared at: packages/catalog/domain/src/values/SpreadsheetTable.value.ts:36; packages/catalog/host/src/internal/importRows.ts:70
- Held as: plain S.String
- Consumers: fileName 223 files/788 uses
- Needs the clear value: stored in importUpload/importDraft, shown on screens, in Activity details
- Sinks: Activity detail in D1: importUploads.ts:369, importConfirm.ts:266, importTakeBack.ts:123, importRemoving.ts:90, importFailed.ts:39, importLists.ts:466-467; HTTP reasons e.g. packages/catalog/domain/src/Import/Imports.handler.ts:~1570 DraftBusy reason `The items of ${draft.fileName} ...`; fileProblem.tooLong({ fileName }) importUploads.ts:224,278 and Reader.main.ts:111,114. Not in logs: Span.line callers pass ids/counts (importConfirm.ts:302, importTakeBack.ts:195)
- Reader's suggestion: Leave as a person-facing value; a law could keep it out of Effect.log* arguments
- Cost: large if wrapped

### 9. Whole failure objects passed as a log argument (driver errors, unknown causes)

- Kind: other
- Declared at: e.g. packages/catalog/host/src/internal/storage.ts:28-29 and packages/access/host/src/internal/storage.ts:29 ('The records could not be reached', failure); packages/drivers/better-auth/src/BetterAuth.service.ts:298 (failed.cause: unknown); apps/inventory/src/server/Models.service.ts:257,330,433,464,648,684,723; packages/kernel/src/Storage.errors.ts:61 says 'a database's error can name a row'
- Held as: unknown / SqlError / D1Error / BetterAuthError.cause
- Consumers: 40 Effect.log* calls outside tooling and tests pass a failure or object as a second argument
- Needs the clear value: diagnosis by whoever reads the server log
- Sinks: server JSON logs (Workers Logs) and OTLP logs; the json/structured logger renders every field of the object. A D1 or Better Auth error message can quote SQL or a row; not traced to a concrete value
- Reader's suggestion: A law: an Effect.log* argument after the message is a Cause, a tagged error from an allowlist, or an object whose keys are SpanKeys. Otherwise log error.type only, as Failures.browser.ts:26-29 already does in deployed browsers
- Cost: medium: about 40 call sites

### 10. Browser log lines exported through OtlpLogger with their full message parts

- Kind: typed-text
- Declared at: apps/inventory/src/web/lib/Otlp.layer.ts:49; console stays quiet via quietConsole apps/inventory/src/web/lib/Failures.layer.ts:76-92
- Held as: log message parts (unknown)
- Consumers: browser logs with objects: Session.browser.ts:197,211 (BetterAuthRefused incl. provider sentence), packages/catalog/web/src/Draft.atoms.ts:611, Upload.atoms.ts:338,345,379, review/SavedProgress.hook.ts:46, HeldDownload.browser.ts:71,82, browserReporter Failures.layer.ts:107 (whole defect cause)
- Needs the clear value: debugging
- Sinks: collector via /otlp forward when browser telemetry is on; a defect cause can hold any value the dying code held. Not traced to a concrete sensitive value
- Reader's suggestion: The same law as the server log arguments, applied to browser code; or an OtlpLogger wrapper that keeps only string parts, as quietConsole does
- Cost: small to medium

### 11. Provider error text (ai.detail) that can quote a row of the person's file

- Kind: other
- Declared at: packages/drivers/openrouter/src/internal/plan.ts:146-158 (providerText option); production off via apps/inventory/src/server/Model.layer.ts
- Held as: plain string, cut to 300 characters, key replaced
- Consumers: 1 log site
- Needs the clear value: debugging in development
- Sinks: development logs only; the test 'a deployed stage' in packages/drivers/openrouter/test/OpenRouter.test.ts holds production
- Reader's suggestion: Keep it. 'ai.detail' is a log annotation key outside the SpanKey registry
- Cost: none

### 12. Absolute paths in the repository CLIs' errors and output

- Kind: os-path
- Declared at: packages/tooling/tool/cli/src/Cli.errors.ts:113 RepoError.path/message; packages/tooling/tool/cli/src/commands/Pr/SessionSources.service.ts:146-148 LookupFailed reason = first line of a PlatformError message (names the HOME-based file); apps/inventory/cli/src/commands/Journey/Journey.errors.ts:40 BrowserMissing.places, Journey.service.ts:105 CHROME_PATH; packages/ontology/src/ReasonMachine.service.ts:85 HOME/.cache; packages/ontology/src/ReasonMachine.service.ts:133 String(error) in a reason; Repo.service.ts:74 RunOptions.cwd/env
- Held as: plain S.String
- Consumers: RepoError.make 99 sites; 163 path-like S.String fields in tooling/apps CLI schemas
- Needs the clear value: the person running the command needs the path to act
- Sinks: stderr through packages/tooling/tool/cli/src/Ending.rules.ts:50-64 (RepoError.message, else Cause.pretty); CI logs (public repository per PrivatePaths.check.ts header). Whether LookupFailed reaches a PR body through `beep pr open`: not checked
- Reader's suggestion: Ask whether paths on a developer's own terminal count. If only committed or public text matters, extend private-paths:check (now scratchpad only) to the PR body and CI output; Redacted would hide the path from the person who needs it
- Cost: medium

### 13. EnvLine.Assignment.value (op.env / op.env.local lines)

- Kind: secret
- Declared at: packages/tooling/tool/cli/src/commands/Infra/InfraSetup.schema.ts:272-279
- Held as: plain S.String 'What it is given, as written'
- Consumers: InfraSetup task (not counted)
- Needs the clear value: rewriting the env file
- Sinks: none found. If op.env.local holds a literal value rather than an op:// reference, any error or print of an EnvLine would show it. Not traced
- Reader's suggestion: S.Redacted on Assignment.value, or confirm that only op:// references are ever there
- Cost: small

### 14. Session cookie (inventory.session_token) and auth headers

- Kind: token
- Declared at: apps/inventory/src/api/v1/Document.rules.ts:28
- Held as: managed by Better Auth; headers redacted by Effect defaults
- Consumers: Better Auth, SessionIdentity.adapter.ts verdictOf(request.headers)
- Needs the clear value: session lookup
- Sinks: none found; apps/inventory/test/server/RefusalLines.test.ts holds that a refused request's log has no cookie, token or body
- Reader's suggestion: None needed; keep the test
- Cost: none

## Tensions

- The Activity record stores and shows names and file names: actorName (packages/kernel/src/Activity.schema.ts:62), people-audit details (peopleAudit.ts:86-88) and file names in details (importConfirm.ts:266 and others). Redacting them fights the Activity screen and the 'after Confirm tells the whole truth' standard (docs/standards/after-confirm.md).
- The import rules say a left-out row's reason must name the column and the value (CLAUDE.md, 'Every row that is left out has a reason'), and ReasonForPerson strings (packages/catalog/contract/src/values/ReasonForPerson.value.ts:14) interpolate file values and file names. Those reasons must stay clear on the wire, so redaction has to stop before the person-facing words.
- The client address and user agent are kept on spans by a recorded choice (docs/standards/config-and-logs.md:103). Redacting them reverses that decision, so it is Benjamin's to make.
- Better Auth (packages/drivers/better-auth/src/BetterAuth.service.ts:178-185) and OpenRouter (OpenRouter.service.ts:97) take plain strings. Emails and passwords must be unwrapped at those library edges, and D1 binds plain text.
- The HTTP contract sends emails to the browser (account menu: BetterAuth.schema.ts:117, SessionView.value.ts:26). A Redacted field there needs S.RedactedFromValue at the contract edge or a plain field in the contract. How S.Redacted encodes through HttpApi JSON was not checked.
- The SKU is the Item aggregate's key (ItemText.schema.ts:79), and @alchemy.run/domain writes it as span attributes and log annotations (Kernel.ts:1618-1625). That is vendored library code, outside span-keys:check; only a surrogate id would remove it.
- SpanValue is plain S.String | S.Finite | S.Boolean (Keys.vocab.ts SpanValue). The registry types the key, not the value, so 'app.ai.prompt' (Answerer.adapter.ts:72, which holds the asker's fixed name today) could take any string.
- Logging.ts:193-196 says a failure line is safe by construction: it prints the tag only, and schema errors never print the value. That holds because no code passes reportInput: true (rg finds none, effect/SchemaIssue.ts:1409). It does not cover the 40 explicit Effect.log*(message, failure) calls, which the json and structured loggers print in full.
- Several log annotation keys are outside the SpanKey registry: 'app.storage.during' (packages/kernel/src/Storage.errors.ts:81), 'app.not_signed_in.cause' (AccessError.errors.ts:78), 'http.origin' and 'http.sec_fetch_site' (packages/kernel/src/SameOrigin.middleware.ts:146-149), 'page.path' (apps/inventory/src/web/lib/Otlp.layer.ts:69), 'errorTag' (packages/client/src/Tab.atoms.ts:79), 'ai.detail' (openrouter plan.ts), 'error.kind' and 'reference' (Logging.ts). A 'log annotation key from the registry' law would first have to add these keys or move them.
- Laws that already guard part of this: span-keys:check (no hand-written span attribute; SpanKey types the keys); keys:check (key-shaped strings in committed files, docs/standards/security.md:30); private-paths:check (home paths and private folders, scratchpad only, names file and line never the value: packages/tooling/tool/cli/src/commands/Laws/PrivatePaths.check.ts:1-13); cause-string:check (no String(cause) or ${cause}); reporting:check (4xx errors declare a severity, so a refusal is one line with no stack). Tests: RefusalLines.test.ts (no cookie, token or body in a refusal log), RequestTelemetry.test.ts (no search words in server spans), and the OpenRouter 'deployed stage' test (no provider text).
- New laws that could check this mechanically: (1) an S.TaggedError or S.Class field whose schema is AccountEmail, SignUpEmail, AuthEmail, DisplayName, a password, or anything annotated sensitive must be S.Redacted; (2) no Redacted.value inside a template literal, String(), a log argument or a Span helper argument; (3) an Effect.log* argument after the message must be a Cause, an allowlisted tagged error, or an object keyed by SpanKey; (4) Effect.annotateLogs keys come from SpanKey (or a LogKey subset); (5) every runtime that builds an HttpClient (browser too) installs CurrentRedactedNames with typedItemQueryParams; (6) ban reportInput: true; (7) Config.String over a name matching SECRET|TOKEN|KEY|PASSWORD is refused in favour of Config.Redacted (today Ci.task.ts:99-103 reads the cache token with Config.String before Redacted.make at Ci.rules.ts:128).

## Not checked

- How Effect 4.2's Cause.pretty and the json/structured loggers render a S.TaggedError's fields. I assumed every field is printed and did not confirm it in node_modules/effect/src/Logger.ts or Cause.ts.
- The text of D1 and Better Auth error messages (whether a D1_ERROR quotes a bound value such as an email).
- How Group and Row aggregate ids are built (only Item's id was traced to the SKU), and whether the model Worker's own routes take query parameters a person types.
- Whether the browser telemetry search leak shows up in an actual exported span. The trace is static, through Effect's internal/tracing.ts; nothing was run.
- The exact attribute list of Effect's server HTTP span (client.address and user_agent.original are taken from the standard's own sentence).
- Whether LookupFailed or RepoError text reaches a PR body or provenance footer through `bun run beep pr open`.
- Test files: I counted snapshots (none) and committed home paths (6 test files hold /home/<user> fixtures). I did not read test logs or fixtures for real emails or names beyond what rg showed.
- packages/ontology, packages/usage and the foundation UI package: only the log sites rg listed were looked at.
- The ErrorReporter attributes of error classes other than StorageUnavailable and NotSignedIn (the only two overriding ErrorReporter.attributes).
- Whether S.Redacted can cross the HttpApi JSON contract, which bears on how emails could go to the browser.
