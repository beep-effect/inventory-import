---
type: Reference
title: "Sensitive values: the two apps"
description: "What the 2026-12-03 census read in the two apps: each sensitive value, where it is declared, who needs it clear and where it could leave as text. A reader's report, not yet a verdict."
about: goals/redacted-audit
---

# Sensitive values: the two apps

Read on 2026-12-03 at main `1fdb0268` by one reader of the census run; a claim marked as a leak was traced by
that reader, and [the critic](critic.md) re-read some. Nothing here is a verdict.

Scope as the reader stated it: apps/inventory (src/server, src/web, cli, test helpers, migrations, seeds, .dev.vars.example, vite.config.ts) and apps/model (Settings, telemetry, SignIn/Session layers, model Worker). Read-only census at worktree .claude/worktrees/redacted-audit, effect 4.2.0 from the root node_modules. Nothing edited or run.

Counts: 24 sites. ip-ua 2 (server span user agent: a real leak whenever a collector or DevTools is on; coarse-limit key: none). typed-text 2 (browser search/filters on client spans: a real leak when browser telemetry is on; browser development failure line). file-content 2 (model-bridge failure logs; file rows in D1 and in prompts). password 2 (TestAccountsOffer.password; seeded test password in SQL/stdout, public). secret 3 (development BETTER_AUTH_SECRET; plain Env typing / ConfigProvider; TLS key PEM). email 2 (SIGN_UP list; AccountEmail in the web shell). name 2 (display names in the UI; actor names in D1). person-id 2 (ids on spans and logs, by design; member id in the live-read path). token 1 (Better Auth tables). os-path 1 group of about 16 CLI message sites. url 1. other 1 (defect causes at the edge). Already Redacted: 4 secrets (OpenRouter key, OTLP authorization on the site and on the model Worker, the model Worker's BETTER_AUTH_SECRET), plus the server query-param redaction and Effect's default header redaction.

## Already redacted

- apps/inventory/src/server/Settings.config.ts:49-56 OpenRouterKey / :82 aiSettings.openRouterKey: S.String decoded to S.Option(S.Redacted(S.String)); blank counts as none. Opened only at packages/drivers/openrouter/src/OpenRouter.service.ts:97, where the key is also replaced with [REDACTED] in the provider text (:99). Model.layer.ts:41 passes it on still redacted.
- apps/inventory/src/server/Settings.config.ts:133 telemetrySettings.authorization: Config.Redacted("OTEL_EXPORTER_OTLP_HEADERS"), split into an Option<Redacted> (:110-117). Opened once at apps/inventory/src/server/Telemetry.layer.ts:134 into the OTLP exporter headers. Tested at test/server/OtlpHeaders.test.ts:21.
- apps/model/src/Telemetry.layer.ts:49-57 Collector.authorization: S.Option(S.Redacted(S.String)); Encoded side declared Redacted (:64-68). It is handed to alchemy layerOtlp still redacted (:100).
- apps/model/src/SignIn.layer.ts:58 siteSecret: Config.option(Config.Redacted("BETTER_AUTH_SECRET")) (name from Bindings.rules.ts:32). The die messages at :69-71 name the setting, never the value.
- apps/inventory/src/server/Observability.layer.ts:20-23 RedactedParams: UrlParams.CurrentRedactedNames = Effect defaults + typedItemQueryParams ["search","filters"] (packages/catalog/contract/src/Catalog.contract.ts:338), so the typed search is REDACTED on the server's request spans. Tested at test/server/RichSpans.slow.test.ts:82.
- Effect default Headers.CurrentRedactedNames (node_modules/effect/src/http/Headers.ts:727-731: authorization, cookie, set-cookie, x-api-key) covers the session cookie the site forwards to the model Worker (apps/inventory/src/server/Models.service.ts:136 carried = [cookie, pageMemberHeader]) wherever headers are printed or traced.
- @beep/observability Logging reporter: a refusal is one line without its reason, so person names in reasons stay out of logs (proved at test/server/Observability.test.ts:95-110: "Example Works (test)" is absent from the line). A Redacted inside a defect prints <redacted> (same test, :57-66, :95).
- apps/inventory/src/web/lib/Failures.layer.ts:82-92 quietConsole: production console lines carry only the message's own text, the tag and the trace id, never the failure object. Failures.browser.ts:26-29 logs only the tag in production.
- apps/inventory/src/server/Model.layer.ts:41 providerText: !production. The provider's error text, which can quote a file row, is logged in development only (packages/drivers/openrouter/src/internal/plan.ts:146-156, capped at 300 characters).
- apps/model/src/Session.layer.ts:79-91, 137-151: spans and log lines carry member and organization ids plus the role, by design never a name or an email (SessionVerdict.annotations).
- Tests already hold secrets as Redacted: apps/inventory/test/stack/Stack.slow.test.ts:162-165 SignInSecret S.Redacted; apps/model/test/Telemetry.test.ts:41,49; apps/model/test/Retention.test.ts:39; apps/inventory/test/server/Observability.test.ts:57,95.

## Sites

### 1. user_agent.original (and client.address) on every server request span

- Kind: ip-ua; traced leak
- Declared at: node_modules/effect/src/http/HttpMiddleware.ts:368-374 (Effect's HTTP server tracer, used by apps/inventory/src/server/App.layer.ts toTracedServe)
- Held as: plain string span attribute taken from the request's user-agent header; client.address from request.remoteAddress
- Consumers: Every request to the site Worker. The UA is not read anywhere in apps/ code.
- Needs the clear value: None in the app. Better Auth separately stores the UA in session.userAgent (see the D1 auth tables site).
- Sinks: Server span attribute, exported to the OTLP collector when OTEL_EXPORTER_OTLP_ENDPOINT is set (Telemetry.layer.ts:111-145) and to Effect DevTools in development (RequestTelemetry.service.ts:125). Not checked whether the Workers fromWeb request sets remoteAddress, so client.address may be empty there.
- Reader's suggestion: Decide whether a UA in traces is acceptable. If it is not, Effect has no switch for this attribute: drop or hash it in the exporter, or wrap the tracer to strip user_agent.original and client.address. Redacted does not apply here.
- Cost: small to medium: one tracer or exporter wrapper plus a RichSpans test

### 2. Items search and filters query parameters on the browser's HttpClient spans

- Kind: typed-text; traced leak
- Declared at: packages/catalog/contract/src/Catalog.contract.ts:306-314 ItemQueryParams.search/filters; browser runtime apps/inventory/src/web/lib/Api.runtime.ts and Telemetry.layer.ts:53-62
- Held as: plain S.String in the URL. The browser runtime sets no UrlParams.CurrentRedactedNames (rg finds no override under apps/inventory/src/web), so only Effect's defaults apply.
- Consumers: Items page search box and filters (packages/catalog/web, not read here). The server side already redacts them (Observability.layer.ts:20).
- Needs the clear value: Sent to the server as the query; the server's FTS search (migrations 0001_init.sql:434-470) needs it.
- Sinks: Effect HttpClient client span url.full/url.query (node_modules/effect/src/http/HttpClient.ts:900-905 addUrlAttributes with the fiber's redacted names). Exported by the browser OtlpTracer through /api/otlp to the collector (Otlp.layer.ts:43-47) once browser telemetry is on. Code path read, not run.
- Reader's suggestion: Provide the same RedactedParams layer (Effect defaults + typedItemQueryParams) in the browser runtime (browserTelemetry or Api.runtime). Add a browser span test.
- Cost: small: one Layer.succeed in the web runtime plus a test

### 3. whole failure objects logged by the model bridge

- Kind: file-content
- Declared at: apps/inventory/src/server/Models.service.ts:257 (ModelsUnreachable.cause), :330 (in-memory member Api failure), :433 {purpose, failure}, :464 {step, failure}, :648, :684, :723 (Cause)
- Held as: unknown / RpcClientError / SchemaError / Cause passed whole to Effect.logWarning or logError
- Consumers: 7 log sites in one file
- Needs the clear value: Whoever debugs needs the error's type. The payload values are not needed.
- Sinks: Effect.log* to the console (Workers Logs, JSON in production) and to the OTLP logger when a collector is set. An Effect SchemaError or RPC error message quotes the actual value: for StageUpload and ImportReview calls that can be file rows, typed decisions or the file name. Possible, not shown.
- Reader's suggestion: Log the tag (Span.errorType, as openrouter plan.ts:149 does) in production and the whole failure in development only, or redact row payloads in the RPC schemas. Matches the existing 'provider text in development only' decision.
- Cost: medium: 7 sites plus a test like Observability.test.ts proving no row text in a line

### 4. defect causes logged whole at the app edge

- Kind: other
- Declared at: apps/inventory/src/server/App.layer.ts:195, :207; logReporter (Cause.pretty for defects) in @beep/observability/Logging
- Held as: Cause<unknown>
- Consumers: 2 sites, plus every defect through ErrorReporter
- Needs the clear value: The stack and message, for debugging.
- Sinks: Console/Workers Logs and OTLP logs. A die value that is a row or request object prints in clear unless it holds Redacted values.
- Reader's suggestion: No Redacted change. The goal's rule should be that a value that can end up in Effect.die is Redacted at its schema; add a law-style test.
- Cost: small

### 5. browser failureLine in development: the whole failure, HttpClientError request bodies included

- Kind: typed-text
- Declared at: apps/inventory/src/web/lib/Failures.browser.ts:26-29
- Held as: unknown error logged via Effect.logError in DEV
- Consumers: Every said failure in the browser (sayError)
- Needs the clear value: A developer debugging locally.
- Sinks: Browser console in DEV, and the browser OtlpLogger to the collector when DEV and telemetry are both on. Effect HttpClientRequest.toJSON prints a JSON body in clear (node_modules/effect/src/http/HttpClientRequest.ts:109-117, HttpBody.ts:273-279), so an item edit, a decision or a typed question can appear.
- Reader's suggestion: Keep it for development, but leave it out of the OTLP logger, or wrap person-typed payload fields in S.RedactedFromValue at the contract so their toJSON reads <redacted>.
- Cost: small (logger filter) or large (contract fields)

### 6. TestAccountsOffer.password (the shared local test password sent to the browser)

- Kind: password
- Declared at: packages/access/contract/src/Session/values/TestAccountsOffer.value.ts:22 (outside this area); consumed in apps/inventory/src/web/components/app/SignedIn.component.tsx:74-81 and AppSidebar.component.tsx:136-138, 242, 304-317
- Held as: plain S.String (1-128)
- Consumers: 13 testAccounts references in 7 apps files (web components and tests: test/server/Auth.slow.test.ts:144, test/stack/Stack.slow.test.ts:158, 237)
- Needs the clear value: Sent over the HTTP contract to the browser and back to Better Auth sign-in. It is the repository's public password, offered only while TEST_ACCOUNTS is on (development). A stage's own TEST_ACCOUNT_PASSWORD is never offered (per .dev.vars.example).
- Sinks: SignedIn.component.tsx:85 logError(cause) of a failed signInWithPassword. Session.browser.ts:197, 211 log a refusal. The cause comes from the Better Auth client (not checked whether it carries the request body). Stack.slow.test.ts:235-237 posts it via HttpClientRequest.bodyJsonUnsafe, so a failed request prints it in test output.
- Reader's suggestion: Low value because the password is public. If the goal wants uniformity, use S.RedactedFromValue in TestAccountsOffer and open it with Redacted.value at the signIn call.
- Cost: small: 1 schema, about 5 call sites, 3 tests

### 7. seeded test-account password in SQL and on stdout

- Kind: password; traced leak
- Declared at: apps/inventory/cli/src/commands/Db/Accounts.rules.ts:34-38 (input.password interpolated into a SQL comment); Accounts.command.ts:37-43; seeds/accounts.sql:2
- Held as: plain string constant testAccountPassword (packages/access/host/TestAccounts)
- Consumers: Accounts.command.ts, Auth.slow.test.ts:37, AddressLimit.slow.test.ts:29
- Needs the clear value: Hashed with Better Auth hashPassword (Accounts.command.ts:37). The plain text is documented in the README by design.
- Sinks: Console.log of the generated SQL (Accounts.command.ts:43) and the committed comment line in seeds/accounts.sql:2. Public and local only, never deployed.
- Reader's suggestion: Probably leave it (a public fixture). Optionally drop the value from the SQL comment and hold it as Redacted until hashPassword.
- Cost: small

### 8. development BETTER_AUTH_SECRET minted by db migrate

- Kind: secret
- Declared at: apps/inventory/cli/src/commands/Db/Migrate.command.ts:100 const secret = Base64.encode(bytes); Migrate.rules.ts:88 withSecret({current, secret})
- Held as: plain string
- Consumers: 2 (the command and the pure rule; Migrate.test.ts)
- Needs the clear value: Written into .dev.vars.
- Sinks: None found. secretSentence (Migrate.rules.ts:71) names no value. The error at Migrate.command.ts:94 names the file path only.
- Reader's suggestion: Redacted.make at minting, Redacted.value only inside withSecret, so a future log of the input cannot print it.
- Cost: small

### 9. Env bindings declared as plain strings and handed whole to ConfigProvider

- Kind: secret
- Declared at: apps/inventory/src/server/env.d.ts:22 OPENROUTER_API_KEY, :27 OTEL_EXPORTER_OTLP_HEADERS, :31 BETTER_AUTH_SECRET, :36 TEST_ACCOUNT_PASSWORD, :37 SIGN_UP; worker.main.ts:33 ConfigProvider.fromUnknown(env)
- Held as: readonly string | undefined (Cloudflare Env typing)
- Consumers: worker.main.ts only (env.DB, env.MODEL, env.ABUSE_LIMIT read directly; everything else through Config)
- Needs the clear value: The platform hands them as strings; Config reads them.
- Sinks: None found for env itself. A ConfigError or SchemaError from a setting that fails to decode can quote the value. SIGN_UP's decode (packages/access/domain/src/Session/values/SignUpSetting.value.ts:46) could put invited emails into an error. Not checked where that error is logged.
- Reader's suggestion: Keep env.d.ts as the platform's type. Rule: every secret or PII setting is read via Config.Redacted or Config.schema over S.RedactedFromValue, and its decode errors never echo the value. Audit SIGN_UP, TEST_ACCOUNT_PASSWORD and BETTER_AUTH_SECRET on the site Worker (packages/access/host signIn).
- Cost: medium (spans packages/access)

### 10. SIGN_UP setting (comma-separated invited emails)

- Kind: email
- Declared at: apps/inventory/src/server/env.d.ts:37; .dev.vars.example SIGN_UP; decoded in packages/access/domain/src/Session/values/SignUpSetting.value.ts:66-79
- Held as: plain string setting; decoded SignUpSetting (not checked whether it holds Redacted emails)
- Consumers: packages/access host and domain (outside this area); the stack (packages/infra, made a secret in PR #437 per memory)
- Needs the clear value: Compared with the signing-up email.
- Sinks: Possible: a decode failure quoting the list; SignInFeatures says 'invited emails only' (contract, not checked whether it lists them).
- Reader's suggestion: Config.schema over S.RedactedFromValue of the list, compared with Redacted.value inside the rule.
- Cost: small to medium

### 11. local TLS private key PEM for dev:https

- Kind: secret
- Declared at: apps/inventory/cli/src/commands/Dev/Https.command.ts:81-87 keyPem; vite.config.ts:27, 48 httpsKey
- Held as: plain string in ToolRun.env (App.service.ts:131-133) and Vite env INVENTORY_HTTPS_KEY_PEM
- Consumers: 2 (the CLI command and vite.config.ts)
- Needs the clear value: Vite's https option needs the PEM text.
- Sinks: None found. ToolUnstarted carries only the tool and the reason; Effect.fn('App.attach') records no arguments. An Effect.die or Formatter.format of a ToolRun would print it.
- Reader's suggestion: Hold the key as Redacted from the read to the env boundary (ToolRun.env values as Redacted, opened in options()). This is a local mkcert key, so low priority.
- Cost: small

### 12. absolute paths in CLI CommandFailed messages

- Kind: os-path; traced leak
- Declared at: apps/inventory/cli/src/App.service.ts:113 file() (absolute under repo root) and :93; messages at Dev/Https.command.ts:51, 84; Db/Migrate.command.ts:94; Db/Reset.command.ts:34; Parity/Record.command.ts:45, 79, 95; Lighthouse.command.ts:62, 101; Lighthouse.rules.ts:137; Build/Report.command.ts:37; Build/Identity.command.ts:70; Build/BundleReport.rules.ts:130; Auth/AuthSchema.command.ts:50; Journey/TwoReviewers.rules.ts:283 noBrowser(places)
- Held as: plain string in CommandFailed.message (Cli.errors.ts:19), with PlatformError cause.message (also holds the path)
- Consumers: About 16 message sites; printed by bin.main.ts:74-76 (Console.error, and Cause.pretty for defects)
- Needs the clear value: The developer must know which file failed.
- Sinks: stderr of the developer's terminal and CI logs: the home directory and username in absolute paths.
- Reader's suggestion: Not Redacted, which would make the message useless. Print paths relative to the repository root (path.relative(root, p)) and keep CHROME_PATH places as given. Ask Benjamin whether OS paths in local CLI output count as sensitive.
- Cost: small to medium: one helper in App.service, about 16 sites, CLI tests

### 13. member, organization ids and role on every span and log line

- Kind: person-id
- Declared at: apps/model/src/Session.layer.ts:79-91, 137-151 (SessionVerdict.annotations); the site's identity middleware (packages/access/host, not read)
- Held as: plain branded ids (MemberId, OrganizationId)
- Consumers: 4 sites in Session.layer.ts plus the site identity middleware
- Needs the clear value: Correlating a request with a tenant and member while debugging. Recorded design: 'ids, never a name or an email'.
- Sinks: Span attributes and log annotations → Workers Logs and OTLP. Pseudonymous by design.
- Reader's suggestion: Keep it (a deliberate decision). The goal should state that ids are allowed and names and emails are not, so the audit does not churn on ids.
- Cost: none

### 14. member id in the live-read address path

- Kind: person-id
- Declared at: apps/inventory/src/server/Model.route.ts:83-86 Addressed.member (S.String → MemberId at :129); api/Model.contract.ts:10-11
- Held as: plain S.String path parameter
- Consumers: Model.route.ts and Models.service.ts (pageMember about 49 refs in 7 files)
- Needs the clear value: Routing the live read and comparing it with the session.
- Sinks: url.full / url.path on the server request span (no redactedPath set for this route) and on the model Worker's spans. pageMemberHeader is forwarded (Models.service.ts:136) and is not in the default redacted header names.
- Reader's suggestion: Same rule as other ids (allowed). Optionally a RedactedPath for the member segment.
- Cost: small

### 15. visitor address in the coarse-limit key

- Kind: ip-ua
- Declared at: apps/inventory/src/server/AddressLimit.service.ts:119-124 key = `${url.host} ${cf-connecting-ip}`
- Held as: plain string
- Consumers: 1 (limit.take → env.ABUSE_LIMIT.limit in worker.main.ts:72)
- Needs the clear value: The rate-limit binding needs the clear key.
- Sinks: None found. Effect.fn('AddressLimit.take') records no arguments; the warnings at :68 and :135 carry no address; CounterFailed.cause (:68) is the binding's exception.
- Reader's suggestion: Optional: Redacted key opened in the binding call. Low value.
- Cost: small

### 16. the signed-in person's email and test-account emails in the web shell

- Kind: email
- Declared at: sessionView.email (AccountEmail, packages/access/contract/src/values/AccountEmail.value.ts); used at apps/inventory/src/web/components/app/AppSidebar.component.tsx:230, 241, 255, 311-314; SignedIn.component.tsx:74-81
- Held as: AccountEmail brand over S.String (plain)
- Consumers: 16 .email refs in 9 apps files (web components, test/web/support/page.ts:257, 274, test/server/People.slow.test.ts:90, Auth/AddressLimit/Stack tests)
- Needs the clear value: Shown on screen (AppSidebar:255), compared to filter the other test accounts (:241), used as a React key (:311), and sent to Better Auth sign-in.
- Sinks: No log of it found in apps/. Same browser development failure-line risk as above (request bodies). If changed to Redacted, the JSX must call Redacted.value at render.
- Reader's suggestion: S.RedactedFromValue in AccountEmail/SignUpEmail (it encodes the clear value on the wire, unlike S.Redacted, which has disallowJsonEncode), with Redacted.value at display, compare and sign-in. Equality: Redacted values compare by reference unless Redacted.getEquivalence is used.
- Cost: medium: about 9 app files plus about 28 test files with fixture emails

### 17. display names in toasts, aria-labels and Activity

- Kind: name
- Declared at: apps/inventory/src/web/components/app/AppSidebar.component.tsx:127, 137, 249-265, 323 (actor.name, target.name, organization.name: DisplayName from @inventory/kernel/Text)
- Held as: DisplayName brand (plain string)
- Consumers: AppSidebar plus web test support (test/web/support/page.ts:221-263)
- Needs the clear value: Shown on screen to the person.
- Sinks: Toast text and aria-label are the screen. Refusal reasons quote names (e.g. LastAdmin 'Dana Whitfield is the only admin.' at Observability.test.ts:97), but the reporter keeps reasons out of log lines.
- Reader's suggestion: Probably keep it plain: a name is the screen's own content. Decide whether names count as Redacted-worthy at all.
- Cost: large if names become Redacted (every reason sentence and Activity record)

### 18. actor names stored in D1 Activity and import rows

- Kind: name
- Declared at: apps/inventory/migrations/0001_init.sql:90, 119, 154 actorName; 0014_import_batch_rows.sql:25 confirmedByName, :34 takenBackByName, :57 decidedBy, :71 decidedByName, :81 actorName
- Held as: TEXT columns read through catalog/usage store schemas (packages, not read)
- Consumers: 54 actorName|ByName refs in 15 apps files (mostly tests and migrations)
- Needs the clear value: Stored in D1 and shown on Activity and Result screens (who confirmed, who decided).
- Sinks: The 'model and D1 disagree' warning (Models.service.ts:705-711) logs counts only. No name log found.
- Reader's suggestion: Storage stays plain. Only domain values would change if names are in scope.
- Cost: large if in scope

### 19. Better Auth tables: session.token, ipAddress, userAgent; account.password hash, accessToken, refreshToken, idToken; user.email/name; invitation.email

- Kind: token
- Declared at: apps/inventory/migrations/0001_init.sql:19, 21, 23, 27, 428 (user_email_lower_idx)
- Held as: TEXT columns owned by Better Auth's schema (generated; cli/src/commands/Auth/AuthSchema.command.ts checks it)
- Consumers: Better Auth (packages/drivers/better-auth, packages/access/host); People lookup by lower(email)
- Needs the clear value: Better Auth reads and writes them; email is matched case-insensitively.
- Sinks: Not checked inside Better Auth. ipAddress and userAgent are stored per session by Better Auth's default.
- Reader's suggestion: Out of reach for Redacted (library-owned). Ask whether Better Auth should stop recording ipAddress/userAgent (an advanced option), and wrap values where our code reads them (SessionLookup, People).
- Cost: small (Better Auth option) / not applicable for Redacted

### 20. imported file content and name in D1 and to the model provider

- Kind: file-content
- Declared at: apps/inventory/migrations/0001_init.sql:121-123, 140, 155-156, 171-176 rowsJson/headJson/fileName; 0010_draft_rows.sql:21 draftUploadJson; 0014_import_batch_rows.sql:16 fileName; prompts at packages/catalog/domain/src/Suggestion/Suggestions.handler.ts:136 (file name + rows) and Assistant/Assistant.handler.ts:128 (the person's typed question)
- Held as: JSON TEXT columns; plain strings in the prompt
- Consumers: The catalog stores and the model handlers (packages, outside this area)
- Needs the clear value: Stored in D1, shown in the review, sent to OpenRouter by design.
- Sinks: OpenRouter (intended). The development-only provider text log (openrouter plan.ts:150-156). Effect AI gen_ai span attributes (node_modules/effect/src/ai/Telemetry.ts:381 output attributes; not checked whether prompt or output text is recorded). Model-bridge failure logs (see that site).
- Reader's suggestion: Do not Redact row values; that would fight the whole review. Make sure no log, span or error carries them: check the Effect AI telemetry attributes and the RPC error logging.
- Cost: medium (verification), large if rows become Redacted

### 21. collector and DevTools addresses

- Kind: url
- Declared at: apps/inventory/src/server/Settings.config.ts:33 optionalUrl (OTEL_EXPORTER_OTLP_ENDPOINT, EFFECT_DEVTOOLS_URL :39); apps/model/src/Telemetry.layer.ts:50 Collector.url S.String
- Held as: Option<URL> / plain S.String
- Consumers: Telemetry.layer.ts:122-124, RequestTelemetry.service.ts:125, exporterFor (model)
- Needs the clear value: The exporter posts to it.
- Sinks: None found. A URL with userinfo or a token in its query would be in clear if ever logged.
- Reader's suggestion: Keep it plain. Optionally refuse a URL with userinfo at decode so credentials go in the Redacted headers.
- Cost: small

## Tensions

- Effect 4.2.0 S.Redacted takes disallowJsonEncode (Schema.ts:16813-16816) and expects a Redacted input. S.RedactedFromValue (:16907) decodes the raw value and encodes the clear value unless disallowEncode is set. For fields that cross the HTTP contract to the browser or go to D1 (email, names), RedactedFromValue is the fit. S.Redacted with disallowJsonEncode fits server-only secrets.
- Recorded design (apps/model/src/Session.layer.ts header; Models.service.ts:11-13): spans and logs carry member and organization ids by design. Treating ids as sensitive would reverse that decision; the goal should say ids are allowed.
- Names and emails are the screen's own content (AppSidebar shows name and email; reasons such as 'Dana Whitfield is the only admin.' name people; Activity rows store actorName). Making them Redacted adds Redacted.value at every render and in every reason sentence. The reporter already keeps reasons out of logs.
- Better Auth owns user, session, account and invitation (0001_init.sql:19-27) and writes token, ipAddress, userAgent, email and the password hash as plain columns. Redacted cannot reach inside the library; only our readers can wrap them, and IP/UA storage is a Better Auth option.
- The CLI rule that a failure names what failed (Cli.errors.ts:13-19) conflicts with redacting OS paths. Relative paths keep the message useful.
- Effect HttpMiddleware writes user_agent.original and client.address unconditionally on a sampled server span (HttpMiddleware.ts:368-374). No Redacted or redacted-names switch reaches it; only a tracer or exporter wrapper can.
- Redacted equality is by reference: comparisons such as AppSidebar.component.tsx:241 (O.contains(email, account.email)) and People's lower(email) matching need Redacted.getEquivalence or an explicit Redacted.value.
- File rows are the product's data: stored in D1, reviewed on screen, sent to OpenRouter by design (Suggestions.handler.ts:136, Assistant.handler.ts:128). Redacting them fights the review; the goal should instead keep them out of logs, spans and error text.
- Commands-only law: any fixture or migration helper the goal adds must be an effect/cli command, never a script.

## Not checked

- packages/* in general (the access, catalog, drivers, kernel, observability and infra contexts) except the few lines cited. In particular: packages/access/host (signIn, where BETTER_AUTH_SECRET, TEST_ACCOUNT_PASSWORD and SIGN_UP are read on the site Worker), SessionLookup, the People lookup and the identity middleware's span annotations.
- packages/catalog/web and packages/client: browser local storage of drafts (useSavedProgress), typed decisions, and whether the Items search goes over GET from the browser (assumed from ItemQueryParams).
- node_modules/alchemy TelemetryRelay (how it reads OTEL_EXPORTER_OTLP_HEADERS and whether it logs headers) and TelemetryRuntime.fromBoundConfig.
- Effect AI telemetry (effect/src/ai/Telemetry.ts, LanguageModel): whether prompt or output text becomes a gen_ai span attribute; and the OpenRouter client's own request logging.
- Whether the Better Auth browser client's failure (SignedIn.component.tsx:85, Session.browser.ts:197, 211) carries the request body with the password.
- Effect TracerHeaderFilter default: whether request headers such as the page member header are recorded on spans.
- Whether Cloudflare's Workers fromWeb request sets remoteAddress (client.address).
- kernel RequestSource.said (what a refused cross-site write logs: origin and fetch-site; judged not personal, not read).
- apps/inventory/test/web/* and most test/server/* beyond grep hits; no snapshot files exist in apps/ (rg found no toMatchSnapshot and no .snap files).
- apps/model/src/Catalog.host.ts, Usage.host.ts, Models.host.ts, Retention.data.ts and BackfillWait.data.ts were not read line by line (grep for log, span and annotate found nothing beyond ConfirmPlanSweep step-only warnings).
- apps/inventory/src/web/pages/* gallery screens (sample data only, by grep).
- Dropped from the list as low value: the browser 'Browser telemetry started' page.path annotation (Otlp.layer.ts:75-76, a path with record ids, no person data); the JourneyFailed message printing persona names (TwoReviewers.command.ts:183, test personas); Pwned and Auth test literal passwords; the CHROME_PATH and DEV_HTTPS_* path settings themselves.
