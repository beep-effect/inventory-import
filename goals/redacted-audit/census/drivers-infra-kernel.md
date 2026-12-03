---
type: Reference
title: "Sensitive values: drivers, infra and kernel"
description: "What the 2026-12-03 census read in drivers, infra and kernel: each sensitive value, where it is declared, who needs it clear and where it could leave as text. A reader's report, not yet a verdict."
about: goals/redacted-audit
---

# Sensitive values: drivers, infra and kernel

Read on 2026-12-03 at main `1fdb0268` by one reader of the census run; a claim marked as a leak was traced by
that reader, and [the critic](critic.md) re-read some. Nothing here is a verdict.

Scope as the reader stated it: packages/drivers (better-auth, d1, openrouter), packages/infra (Alchemy stacks, deployment config, env/op.env, SIGN_UP, PREVIEW_ACCESS, secrets), packages/kernel (Member, Activity, ids, errors, middleware). Read-only census of the worktree at .claude/worktrees/redacted-audit. I edited nothing and ran no tests.

Counts: 32 sites, grouped. 9 schemas or values are already Redacted: BetterAuthSettings.secret, ConfiguredSecret.secret, OpenRouterSettings.apiKey, AccessOn.apiKey, the secretOf/redactedTextOf readers, GivenSignInSecret, GivenLocalSettings, SIGN_UP, and the collector header. Every deploy token or password read in GitHub.stack goes through secretOf. Of the sites in the list: password 3, email 4, name 2, secret 4, api-key 2, token 3, os-path 4, person-id 4, typed-text 2, file-content 3, url 1, other 1. The clear spots that most need fixing: (1) Credentials/NewAccount.password are plain S.String; the form's Redacted password is opened into them at access/web SignIn.form.ts:120/:145. (2) AuthEmail is plain, and a SchemaError on the session answer can quote it into BetterAuthError.cause, which is logged. (3) ResolvedAuth.secret is a plain string, and the ephemeral secret is never wrapped. (4) The OpenRouter key is opened at OpenRouter.service.ts:97 even in production, where it is unused. (5) PREVIEW_ACCESS emails are plain after Inventory.stack.ts:165. (6) OS paths reach error causes and messages in InventoryLocal.stack.ts:136 and OpReferences ReferenceFileUnreadable. Nothing showed a clear leak today (no actualLeak=true).

## Already redacted

- packages/drivers/better-auth/src/BetterAuth.config.ts:69 BetterAuthSettings.secret: S.Redacted(S.String) + OptionFromOptionalKey (BETTER_AUTH_SECRET). Opened once, at packages/drivers/better-auth/src/BetterAuth.service.ts:178 (Redacted.value inside AuthSecret.match), then handed on as plain `ResolvedAuth.secret: string` (BetterAuth.service.ts:61) to the host's options builder (packages/access/host/src/AuthOptions.config.ts:218, `secret: input.secret`), so it sits in the clear inside betterAuth's options object for the life of the isolate. Opened close to its use. The ephemeral development secret (BetterAuth.service.ts:67-78) is made as a plain string and never wrapped.
- packages/drivers/better-auth/src/BetterAuth.schema.ts:254 ConfiguredSecret.secret: S.Redacted(SigningSecret) (32+ chars). Inside resolveAuthSecret (:316) it is length-checked through the schema without being opened by hand.
- packages/drivers/openrouter/src/OpenRouter.config.ts:58-68 OpenRouterSettings.apiKey: S.String -> S.Redacted -> Option(KeyText.pipe(S.Redacted)). Opened at :28 (holdsKey), only to check that the key is not blank.
- packages/drivers/openrouter/src/OpenRouter.schema.ts:151 AccessOn.apiKey: S.Redacted(S.String). Passed still Redacted to OpenRouterClient.layer({ apiKey }) (OpenRouter.service.ts:109), which builds a bearer header. Effect's Headers redact `authorization` by default (effect/http/Headers CurrentRedactedNames). It is ALSO opened at OpenRouter.service.ts:97 (`const key = Redacted.value(access.apiKey)`) and kept as a plain string in a closure for the life of the layer. The only use is Str.replaceAll, which scrubs the key out of provider text in development. The opening happens even when providerText is false: far from its use and unneeded in production.
- packages/infra/src/internal/deployment.ts:38 secretOf: Config.Redacted + option, opened at :41 only to check for non-blank. The same pattern is at :52 redactedTextOf (opened at :55, non-empty check). These are the readers behind every deploy secret: OPENROUTER_API_KEY, PREVIEW_TEST_ACCOUNT_PASSWORD, PREVIEW_ACCESS, SIGN_UP, the collector authorization, CLOUDFLARE tokens and TURBO_CACHE_* tokens.
- packages/infra/src/Inventory.stack.ts:85 GivenSignInSecret Context.Reference<Option<Redacted<string>>>, :98 GivenLocalSettings Record<string, Redacted<string>> (from .dev.vars via InventoryLocal.stack.ts:147-156), :150 Alchemy.Random('SignInSecret').text (Redacted). All three go to the Worker env still Redacted (BETTER_AUTH_SECRET :304, modelWorkerEnv :260, ...localSettings :323).
- packages/infra/src/Inventory.stack.ts:160 SIGN_UP read with redactedTextFrom: it stays Redacted and is bound as secret_text (:321).
- packages/infra/src/Inventory.stack.ts:163-165 PREVIEW_ACCESS read as Redacted, then opened at :165 (O.map(namedToOpen, Redacted.value)) and decoded into a plain AccessEmails array, which goes to the Cloudflare Access policy at :287-291. The clear value is needed there, but from that point it is plain strings (see sites).
- packages/infra/src/Inventory.stack.ts:173 collector authorization read with secretOf (Redacted). It goes to ObservabilityDestination headers still Redacted (:190). It is opened at :313, URI-encoded and wrapped again at once as OTEL_EXPORTER_OTLP_HEADERS. That opening is local and correct.
- packages/infra/src/Inventory.stack.ts:219-226 minted TestAccountPassword (Alchemy.Random, Redacted). It is opened at :226 ON PURPOSE into the stack's output `testAccountPassword` when the deploy is not a workflow and HIDE_TEST_ACCOUNT_PASSWORD is not set. Alchemy prints that output to the deploying terminal. Not checked: whether Alchemy also keeps outputs in Cloudflare.state().
- packages/infra/src/StagePlan.rules.ts:443-456 givenPreviewAccess: opens the value for validation only and returns the original Redacted.
- packages/infra/src/GitHub.stack.ts:163-186, 293-295: preview token, SIGN_UP, model key, preview password, PREVIEW_ACCESS and the turbo read/write tokens are all read with secretOf and handed Redacted to GitHub.Secret values (:214-265, :299-313). Not checked: whether productionToken.value (:218, from Cloudflare.ApiToken) is Redacted.
- packages/infra/src/OpReferences.stack.ts:128 Config.Redacted(name), read only to test whether a variable is set; it is never opened.
- Tests already guard some sinks. Openrouter: OpenRouter.test.ts:794-796 and :1076 check that the serialized logs leave out the key. Better-auth: BetterAuth.layer.test.ts:165, :189, :468-469 check that span attributes leave out the key, the cookie and the email. Kernel: Kernel.test.ts:75 checks that Forbidden.reason does not contain the person's name. Infra: StagePlan.test.ts:55-57 checks that the PREVIEW_ACCESS refusal does not repeat its emails; OpReferences.test.ts:309 checks that a refusal does not repeat op:// references.

## Sites

### 1. Credentials.password / NewAccount.password (BetterAuthClient)

- Kind: password
- Declared at: packages/drivers/better-auth/src/BetterAuthClient.schema.ts:33, :58
- Held as: plain S.String (`Typed`) inside S.Opaque structs; the description says 'never logged' but the type does not enforce it
- Consumers: Credentials: 12 files, ~40 hits. NewAccount: 7 files, ~21 hits. Built at packages/access/web/src/SignIn/SignIn.form.ts:120 and :145 by Redacted.value(fields.password): the form holds the password Redacted and this driver's schema is where it becomes plain. Also used in BetterAuthClient.service.ts:104-117 and Session.browser.ts.
- Needs the clear value: Only Better Auth's browser client call client.signIn.email / client.signUp.email (BetterAuthClient.service.ts:108, :116). That is the one place it must be opened.
- Sinks: None found today. Possible sinks: the Opaque struct prints the password in the clear through JSON.stringify, String() or a Formatter. Effect.fn('BetterAuthClient.signIn') spans do not record arguments (not checked in the browser telemetry exporter). packages/drivers/better-auth/test/BetterAuthClient.test.ts:49 round-trips Credentials through S.fromJsonString in a test.
- Reader's suggestion: Declare password as S.Redacted(S.String). Keep it Redacted from the form (it already is) through to asked(), and open it inside the client call lambda only. This removes the two Redacted.value calls in SignIn.form.ts.
- Cost: small: two schemas, two openings that move into BetterAuthClient.service.ts, and test fixtures

### 2. Credentials.email / NewAccount.email

- Kind: email
- Declared at: packages/drivers/better-auth/src/BetterAuthClient.schema.ts:32, :57
- Held as: plain S.String
- Consumers: same files as above (~12)
- Needs the clear value: Sent to Better Auth sign-in and sign-up. The form shows it back to the person as they type.
- Sinks: None found. Possible: the same struct-printing paths as the password.
- Reader's suggestion: Use the shared email schema once it is Redacted (AccountEmail / SignUpEmail in access) instead of a bare S.String, or S.Redacted(S.String) here.
- Cost: small

### 3. NewAccount.name / NewOrganization.name

- Kind: name
- Declared at: packages/drivers/better-auth/src/BetterAuthClient.schema.ts:56, :82
- Held as: plain S.String
- Consumers: NewAccount 7 files; NewOrganization 8 files (SignIn.atoms.ts, SignIn.form.ts)
- Needs the clear value: Sent to Better Auth, then stored in D1 and shown on screen everywhere as Member.name / organizationName.
- Sinks: None found
- Reader's suggestion: Decision for Benjamin: whether display names count as PII to redact. If yes, the kernel's DisplayName (below) is the place, not this driver.
- Cost: small here; large if DisplayName changes

### 4. AuthEmail (AuthSession.email, AuthSessionAnswer.user.email)

- Kind: email
- Declared at: packages/drivers/better-auth/src/BetterAuth.schema.ts:88 (used :117, :162)
- Held as: plain S.String with maxLength(254) + pattern
- Consumers: AuthEmail: 5 files, ~19 hits. AuthSession: 14 files, ~53 hits (apps/model/src/SignIn.layer.ts, packages/access/host/src/internal/signedIn.ts:31 copies it into SignedInUser.email, tests including access/host/test/support/dana.ts)
- Needs the clear value: Shown in the account menu, which reaches the browser through the session answer. Compared or looked up by the access host.
- Sinks: authSessionOf (:212) decode failure: the SchemaError issue text quotes the offending value (an email that fails the pattern). It is wrapped as BetterAuthError.cause (S.Defect includeStack) at BetterAuth.service.ts:248 and apps/model/src/SignIn.layer.ts:119/133. packages/access/host/src/internal/storage.ts:73 sends BetterAuthError to `unreachable`. The catalog's twin of that helper logs the whole failure (packages/catalog/host/src/internal/storage.ts:28 Effect.logWarning(..., failure)); not verified line by line for access. Spans carry only auth.signed_in (BetterAuth.service.ts:249), and a test checks that the email is not in the attributes (BetterAuth.layer.test.ts:469).
- Reader's suggestion: AuthEmail -> S.Redacted(email check), or decode into the access context's Redacted email. Map the authSessionOf failure to an issue without the actual value before it becomes a cause.
- Cost: medium: it flows into SignedInUser and the session answer the browser reads, and the browser needs the clear value (encode to clear text at the HTTP boundary)

### 5. ResolvedAuth.secret (signing secret handed to host options)

- Kind: secret
- Declared at: packages/drivers/better-auth/src/BetterAuth.service.ts:61
- Held as: plain string (opened from Redacted at :178; the ephemeral one at :67-78 is never wrapped)
- Consumers: 1 file in the driver (4 hits) + packages/access/host/src/AuthOptions.config.ts:218
- Needs the clear value: Better Auth's own options take `secret: string`.
- Sinks: Held in the betterAuth options object (auth.options), which the driver reads back at :196 (only basePath is decoded). No log found. A defect that pretty-prints auth.options would expose it (none found).
- Reader's suggestion: Make ResolvedAuth.secret Redacted<string> and open it in AuthOptions.config.ts where it enters betterAuth(...). Wrap the ephemeral Base64 secret with Redacted.make at :77.
- Cost: small

### 6. BetterAuthError.cause

- Kind: file-content
- Declared at: packages/drivers/better-auth/src/BetterAuth.errors.ts (BetterAuthError, cause: S.Defect({ includeStack: true }))
- Held as: unknown defect, encoded as Json
- Consumers: BetterAuth.service.ts:80, :194, :233, :245-248; apps/model/src/SignIn.layer.ts:119; packages/access/host/src/internal/storage.ts:71-73
- Needs the clear value: Diagnostics only
- Sinks: BetterAuth.service.ts:298 Effect.logError('Better Auth could not answer an /api/auth request', failed.cause) logs whatever Better Auth or its Kysely/D1 adapter rejected with. That can include SQL error text or a SchemaError quoting a session row (an email). access/host storage.ts:73 probably logs it too (see above).
- Reader's suggestion: Log a summarized cause: the error name and a message stripped of values. Keep the full defect out of the log line, or run it through a scrubber.
- Cost: small

### 7. Better Auth sign-in request body (passes through BetterAuth.handle)

- Kind: password
- Declared at: packages/drivers/better-auth/src/BetterAuth.service.ts:225-240 (web Request)
- Held as: web Request (body unread by the driver)
- Consumers: 1
- Needs the clear value: Better Auth reads the password from the body.
- Sinks: Span carries only auth.endpoint (an SDK template, never the query or body) and the HTTP method and status. Checked by BetterAuth.layer.test.ts:165. None found.
- Reader's suggestion: Nothing to wrap. Keep the existing test.
- Cost: none

### 8. AuthUserId / AuthOrganizationId

- Kind: person-id
- Declared at: packages/drivers/better-auth/src/BetterAuth.schema.ts:36, :62
- Held as: branded S.String (IdText)
- Consumers: AuthUserId: 6 files, ~22 hits
- Needs the clear value: Stored in D1 and compared; decoded into kernel UserId / OrganizationId.
- Sinks: Not in driver spans. Downstream they become actor.id / organization.id annotations (kernel row below).
- Reader's suggestion: Leave plain: opaque ids. Decision for Benjamin: whether pseudonymous ids in telemetry are acceptable.
- Cost: n/a

### 9. OpenRouter key opened into closure `key`

- Kind: api-key
- Declared at: packages/drivers/openrouter/src/OpenRouter.service.ts:97
- Held as: plain string captured by providerText's replaceAll closure
- Consumers: 1 (line 99)
- Needs the clear value: Only for scrubbing provider text in development (providerText true).
- Sinks: None found. Used only as the search string of Str.replaceAll. Tests at OpenRouter.test.ts:794-796 and :1076 check that the key is not in the logs.
- Reader's suggestion: Open it only inside the providerText branch: O.some(detail => Str.replaceAll(Redacted.value(access.apiKey), '[REDACTED]')(detail)). It is then never held in the clear in production.
- Cost: small

### 10. ModelPrompt.prompt / ModelPrompt.system

- Kind: typed-text
- Declared at: packages/drivers/openrouter/src/OpenRouter.schema.ts:396-414 (prompt :406, system :401)
- Held as: plain S.String, up to 100,000 chars
- Consumers: Driver: plan.ts:116-120. Outside the driver: catalog/domain ModelQuestion.value.ts, catalog/host Answerer.adapter.ts, apps/inventory test support (5 files, ~16 hits).
- Needs the clear value: Sent to the provider (OpenRouter) as the prompt; rows from the person's file are quoted in it.
- Sinks: Spans and log lines name only the model, tokens, cost and error.type (plan.ts:147-161, :208-219, :237; service.ts:116-131): the prompt is never logged. Possible: an AiError / InvalidOutputError description (plan.ts:132) and provider error text can echo the prompt. `ai.detail` logs that text in development only (plan.ts:150-156), scrubbed of the key but NOT of row content.
- Reader's suggestion: Decision for Benjamin: whether file rows in prompts count as sensitive. If yes, S.Redacted on prompt, opened in plan.ts at Prompt.make. `ai.detail` already stays off in deployed stages.
- Cost: medium: catalog's question builders and tests construct it

### 11. ModelAnswer.value / provider error text (warningDetail)

- Kind: file-content
- Declared at: packages/drivers/openrouter/src/internal/plan.ts:68-78 (warningDetail), :149-156 (ai.detail)
- Held as: plain string, truncated to 300 chars
- Consumers: 1 log site
- Needs the clear value: Developer diagnostics in development only
- Sinks: Effect.logWarning('Model call failed') annotated with ai.detail when providerText is on (development: apps/inventory/src/server/Model.layer.ts:40 sets providerText to !production). The comment says it can quote a row of the person's file.
- Reader's suggestion: Leave as is (an intentional development trade-off, recorded by Benjamin 2026-11-29), or tag the annotation as redacted when it is exported off-box.
- Cost: small

### 12. D1Error.cause

- Kind: file-content
- Declared at: packages/drivers/d1/src/D1.errors.ts (D1Error, cause: S.Defect({ includeStack: true }))
- Held as: unknown defect
- Consumers: D1.service.ts (encode/execute/decode), catalog/host internal/storage.ts, importUploads.ts, importTakeBack.ts
- Needs the clear value: Diagnostics
- Sinks: Encode and decode stages: a SchemaError cause quotes the refused value, which may be a request value (a row field, an email) or a stored row. Catalog drops it, dying with an Invariant message only (catalog/host/src/internal/storage.ts:44-48). Execute stage: logged whole, catalog/host/src/internal/storage.ts:28 Effect.logWarning('The records could not be reached', failure); D1's own SQL error text is usually a constraint name, not values. Spans carry db.operation.batch.size and returned_rows only (D1.service.ts:110, 120, 214). Effect SQL spans carry db.query.text, the compiled SQL with placeholders and no params (effect/src/sql/Statement.ts:1431).
- Reader's suggestion: Do not wrap. Add a rule (or law) that D1Error.cause is never logged raw for the encode and decode stages, as catalog already does. Check that the access host follows it too.
- Cost: small

### 13. D1 test layer migration filename

- Kind: os-path
- Declared at: packages/drivers/d1/src/D1.test-layer.ts:112-113
- Held as: plain string path in D1Error.cause (PlatformError)
- Consumers: test layer only
- Needs the clear value: Reading the migration file
- Sinks: PlatformError message (absolute path) inside D1Error.cause in a test failure
- Reader's suggestion: Leave: test-only
- Cost: none

### 14. AccessEmails / AccessEmail (PREVIEW_ACCESS decoded)

- Kind: email
- Declared at: packages/infra/src/Stage.schema.ts:604 (AccessEmail), :623 (AccessEmails)
- Held as: S.String split into NonEmptyArray of plain lower-cased strings
- Consumers: StagePlan.rules.ts:415-457 (accessEmailsFor, givenPreviewAccess), Inventory.stack.ts:164-165, :287-291, GitHub.stack.ts:186
- Needs the clear value: The Cloudflare Access policy include list (Inventory.stack.ts:290) needs each email in the clear.
- Sinks: The decoded list is plain from Inventory.stack.ts:165 on. It goes into the Website resource's props, which Alchemy keeps in Cloudflare.state() (not checked whether Alchemy stores props in the clear). MissingPreviewAccess's message never repeats the value (StagePlan.rules.ts:377-386; test StagePlan.test.ts:55-57). A failed S.decodeOption gives no issue text, so nothing quotes the input.
- Reader's suggestion: Decode into Redacted<NonEmptyArray<Redacted<string>>> or keep the list Redacted until the policy literal. Ask whether Alchemy state holding the emails is acceptable.
- Cost: medium: depends on what Alchemy's Access props accept

### 15. SIGN_UP (production sign-up list)

- Kind: email
- Declared at: packages/infra/src/Inventory.stack.ts:160 (redactedTextFrom), GitHub.stack.ts:168
- Held as: Option<Redacted<string>> (Config.Redacted)
- Consumers: Inventory.stack.ts:321, :331; GitHub.stack.ts:228-233; StagePlan.rules.ts:328 givenSignUpList
- Needs the clear value: The Worker reads it (bound as secret_text); the app compares sign-up emails against it.
- Sinks: None found in infra. The stack output says only 'the named emails' or 'closed'.
- Reader's suggestion: Already right. Check the app side (Settings.config.ts) keeps it Redacted (outside this area).
- Cost: none

### 16. Minted test-account password shown in stack output

- Kind: password
- Declared at: packages/infra/src/Inventory.stack.ts:213-234 (testPassword.shown, opened :226)
- Held as: Output<Redacted<string>> opened to Output<string>
- Consumers: 1 (stack return :334)
- Needs the clear value: Yes, by decision: the person deploying a test stage from their own machine reads it to sign in.
- Sinks: Printed to the deploying terminal by Alchemy, an intentional display. Hidden in a workflow (:222) and when HIDE_TEST_ACCOUNT_PASSWORD is set (:224). Not checked: whether Alchemy persists stack outputs in Cloudflare.state(); if it does, the password sits in the state store in the clear.
- Reader's suggestion: Keep, but confirm Alchemy output persistence. If outputs are stored, show it through a one-off print instead of the stack output.
- Cost: small

### 17. SignInSecret (Alchemy.Random) and GivenSignInSecret

- Kind: secret
- Declared at: packages/infra/src/Inventory.stack.ts:85, :147-150
- Held as: Redacted / Output<Redacted>
- Consumers: Inventory.stack.ts:260 (modelWorkerEnv), :304 (BETTER_AUTH_SECRET); InventoryLocal.stack.ts:147, :183
- Needs the clear value: The Worker binding (Alchemy writes it as a secret)
- Sinks: None in code. By decision I3 it is kept in Alchemy's state (deployed stages); encryption of that state was not checked.
- Reader's suggestion: Already Redacted; nothing to change in code.
- Cost: none

### 18. .dev.vars settings (GivenLocalSettings)

- Kind: secret
- Declared at: packages/infra/src/InventoryLocal.stack.ts:150-156; Inventory.stack.ts:98
- Held as: Record<string, Redacted<string>> via secretOf
- Consumers: Inventory.stack.ts:254, :323
- Needs the clear value: The Worker env under alchemy dev
- Sinks: None found. All settings, including non-secret ones, are kept Redacted.
- Reader's suggestion: Already right
- Cost: none

### 19. .dev.vars absolute path in the refusal

- Kind: os-path
- Declared at: packages/infra/src/InventoryLocal.stack.ts:128-140
- Held as: plain string path; the error message interpolates unread.message
- Consumers: 1
- Needs the clear value: Reading the file
- Sinks: The ConfigError message at :136 includes `${unread.message}` from the PlatformError, which carries the absolute file path. The cause keeps the PlatformError. Alchemy prints it on the terminal.
- Reader's suggestion: Name the file relative to the repo (the message already says apps/inventory/.dev.vars) and drop unread.message, or keep only the PlatformError reason tag.
- Cost: small

### 20. LinkedWorktree (absolute worktree folder)

- Kind: os-path
- Declared at: packages/infra/src/Inventory.stack.ts:123; InventoryLocal.stack.ts:162-171
- Held as: Context.Reference<Option<string>>, plain absolute path
- Consumers: Inventory.stack.ts:255-257; StagePlan.rules.ts:270-280 localWorkerName (only Hash.string(folder) leaves)
- Needs the clear value: Only to hash it into a Worker-name suffix
- Sinks: None found. Only a base-36 hash reaches the Worker name.
- Reader's suggestion: Optional: hash at the source so the path never travels. Low priority.
- Cost: small

### 21. PersonalStageName dev_<user> (OS user name)

- Kind: person-id
- Declared at: packages/infra/src/Stage.schema.ts:128
- Held as: plain S.String with pattern
- Consumers: InfraStage.service.ts:34, :74; StagePlan.rules.ts:268-280 (Worker names); Stage.schema.ts:849
- Needs the clear value: Alchemy stage name, local Worker names, the local state folder
- Sinks: NotOnThisMachine / StageNotDeployed message interpolates the stage name (InfraStage.service.ts:74). Local Worker names inventory-<worker>-dev-<user>. Stays local (personal stages never deploy).
- Reader's suggestion: Leave: local-only machine user name. Ask whether he cares.
- Cost: n/a

### 22. 1Password reference map (op:// vault/item/field names)

- Kind: secret
- Declared at: packages/infra/src/OpReferences.stack.ts:120-141 referencesWanted -> Record<string,string>; OpReferences.rules.ts:91-113 ReferenceValue
- Held as: plain strings
- Consumers: OpReferences.stack.ts:155-158 (OnePassword.SecretReferences)
- Needs the clear value: 1Password's provider must be given the references
- Sinks: Not secrets, but op.env says the owner's vault and item names are kept out of the public file (env/op.env.local). SecretReferencesError.cause (:36-48, S.Defect includeStack) holds the 1Password provider's failure, which may quote a reference; Alchemy prints the cause. Its message itself names no reference (test OpReferences.test.ts:309).
- Reader's suggestion: Optional: wrap references as Redacted until handed to the provider, and summarize the provider's cause rather than keeping it whole.
- Cost: small

### 23. ReferenceFileUnreadable.cause

- Kind: os-path
- Declared at: packages/infra/src/OpReferences.stack.ts:69-90, used at :134-138
- Held as: S.Defect({ includeStack: true }) holding a PlatformError
- Consumers: 1
- Needs the clear value: no
- Sinks: PlatformError carries the absolute path (path.resolve(import.meta.dirname, '..', file)) and a stack. Alchemy keeps the refusal as the cause of the ConfigError (deployment.ts:131-140) and prints it. The `message` itself uses the relative packages/infra/<file>.
- Reader's suggestion: Store only the reason tag, not the PlatformError.
- Cost: small

### 24. Collector authorization (OTEL_EXPORTER_OTLP_HEADERS)

- Kind: api-key
- Declared at: packages/infra/src/Inventory.stack.ts:171-174, :312-314; StagePlan.rules.ts:515-561 telemetryFor/modelCollectorFor generic <Secret>
- Held as: Option<Redacted<string>>
- Consumers: Inventory.stack.ts:190, :263, :312
- Needs the clear value: The Worker env and Cloudflare destination headers
- Sinks: None found
- Reader's suggestion: Already right. The rules are generic in <Secret>, so they cannot open it.
- Cost: none

### 25. Cloudflare/GitHub deploy tokens (preview token, ProductionDeployToken), TURBO_CACHE_READ/WRITE_TOKEN

- Kind: token
- Declared at: packages/infra/src/GitHub.stack.ts:163-164, :209-219, :293-313; TurboCache.rules.ts:152-163
- Held as: Option<Redacted<string>> via secretOf; productionToken.value is Alchemy's output (Redacted not verified)
- Consumers: GitHub.Secret values only
- Needs the clear value: Written to GitHub secrets
- Sinks: None found. Stack outputs print only 'written' or 'none'.
- Reader's suggestion: Already right. Verify productionToken.value's type.
- Cost: none

### 26. PRODUCTION_APPROVER GitHub login; Cloudflare account ids

- Kind: person-id
- Declared at: packages/infra/src/GitHub.stack.ts:158-165; internal/deployment.ts:84-102 (CloudflareAccountId, GitHubLogin)
- Held as: plain strings
- Consumers: GitHub.stack.ts:197 reviewers, :224/:270/:288 GitHub.Variable
- Needs the clear value: Environment reviewers and account variables, which are public-ish by design
- Sinks: Written as GitHub variables, not secrets (by design)
- Reader's suggestion: Leave
- Cost: n/a

### 27. DisplayName (Member.name, Member.organizationName, Activity.actorName, AgentRun.agent)

- Kind: name
- Declared at: packages/kernel/src/Text.schema.ts:21; Member.schema.ts:117, :140; Activity.schema.ts:62; AgentRun.schema.ts:29
- Held as: plain S.String 1-200 chars
- Consumers: DisplayName: 49 files, ~173 hits. actorName: 71 files, ~153 hits. organizationName: 74 files, ~136 hits.
- Needs the clear value: Shown on every screen (members, activity list, account menu), stored in D1, and sent over the HTTP contract to the browser.
- Sinks: Spans and logs carry ids only (Member.annotations :164-168: actor.id, actor.role, organization.id); test Kernel.test.ts:75 checks that Forbidden.reason leaves out the person's name. Actor.context.ts:50 interpolates organizationName into Forbidden.reason, and :57 the agent's name. The error reporter's refusal line logs only the error name and the request (packages/foundation/primitive/observability/src/Logging.ts:215), so reason is not logged, but it is sent to the browser (intended). AgentRun.annotations puts agent.name ('Assistant', not a person) on spans and logs (Agent.context.ts:46-47).
- Reader's suggestion: Decision for Benjamin: redacting person names would mean S.Redacted on a field that every screen and the HTTP contract need in the clear. Encode at the boundary. Large; probably keep plain and enforce 'ids only in telemetry' with a law instead.
- Cost: large: about 170 files, the HTTP contract, D1 rows and the Activity model

### 28. Activity.detail / Activity.action

- Kind: typed-text
- Declared at: packages/kernel/src/Activity.schema.ts:68, :75
- Held as: plain S.String (detail up to 4000, may be empty)
- Consumers: Activity: about 111 files, ~408 hits (with the Activity word)
- Needs the clear value: Stored in D1 (the audit trail) and shown in the Activity list
- Sinks: Its sentence can quote item codes or values from the imported file (by description 'what it was done to'). No span or log of it found in the kernel. Downstream not checked.
- Reader's suggestion: Keep plain (product data). Say so in the goal's rule: Activity is a record, not telemetry.
- Cost: n/a

### 29. MemberId / UserId / OrganizationId on every span and log line

- Kind: person-id
- Declared at: packages/kernel/src/Ids.id.ts:35, :63, :92; Member.schema.ts:164-168 annotations; SessionLookup.port.ts:85
- Held as: branded S.String (IdText)
- Consumers: MemberId: 102 files, ~300 hits. UserId: 20 files, ~76 hits.
- Needs the clear value: Keys in D1, permissions, the HTTP contract
- Sinks: Intentional: Span.note and annotateLogs of actor.id and organization.id on every request (packages/access/host/src/SessionIdentity.adapter.ts:65-72, SessionLookup.adapter.ts:74).
- Reader's suggestion: Keep (pseudonymous ids, by design). Record it as an explicit decision in the goal.
- Cost: n/a

### 30. SessionLookup.verdictOf(headers) (session cookie)

- Kind: token
- Declared at: packages/kernel/src/SessionLookup.port.ts:108
- Held as: effect/http Headers (cookie redacted by default CurrentRedactedNames: authorization, cookie, set-cookie, x-api-key)
- Consumers: access host adapters
- Needs the clear value: Better Auth reads the cookie
- Sinks: None found. Headers print redacted. BetterAuth.layer.test.ts:468 checks that the cookie is not in span attributes.
- Reader's suggestion: Leave. If the app adds its own auth header (e.g. a CSRF token), add it to CurrentRedactedNames.
- Cost: none

### 31. RequestSource.origin / fetchSite (SameOrigin)

- Kind: url
- Declared at: packages/kernel/src/SameOrigin.middleware.ts:61-80, :112-118, :146-150
- Held as: plain S.String
- Consumers: apps/inventory/src/server/SameOrigin.layer.ts:54; packages/access/host/src/SignIn.route.ts:130
- Needs the clear value: Compared with the app's origins
- Sinks: Logged as http.origin on a refused write, but only when it is a valid browser origin; anything else reads 'unreadable' (:55-57). That is a sanitized sink.
- Reader's suggestion: Leave
- Cost: none

### 32. Invariant.message / BetterAuthInvariant.message

- Kind: other
- Declared at: packages/kernel/src/Invariant.errors.ts:26; packages/drivers/better-auth/src/BetterAuth.errors.ts (BetterAuthInvariant)
- Held as: plain S.String; the description says it is never row content or a secret
- Consumers: many die sites
- Needs the clear value: Diagnostics
- Sinks: Cause.pretty when the reporter logs defects (Logging.ts:208-214). Every message in this area is a constant.
- Reader's suggestion: A lint or law could require the message to be a literal (no template with a value).
- Cost: small

## Tensions

- Better Auth's own API takes `secret: string` in its options and plain {email, password} in client.signIn.email: the Redacted wrapper must be opened at the library edge. Done in BetterAuthClient.service.ts and AuthOptions.config.ts, it is a single opening.
- Cloudflare Access policy include list (Inventory.stack.ts:290) needs each email in the clear, and Alchemy persists resource props in Cloudflare.state(). Not checked whether that state is encrypted, so Redacted cannot keep the emails out of the state record.
- The minted test password at Inventory.stack.ts:226 is opened on purpose by a recorded decision (shown to a person deploying from their own machine). Redacting it would undo that decision.
- DisplayName, AuthEmail and SignedInUser.email are shown on screen and sent over the HTTP contract (the account menu, Members, Activity). S.Redacted encodes to the clear only through S.RedactedFromValue or a boundary encode. Making them Redacted touches the API schema the browser decodes (about 170 files for DisplayName). That fights 'the person's experience comes first' unless it is done at the codec edge.
- Activity.detail is an audit-trail record that the product shows and stores (CLAUDE.md: the result tells the whole truth). It is not telemetry, so redacting it would fight the import rules.
- Development `ai.detail` (plan.ts:149-156) deliberately logs provider text that can quote a row: Benjamin's 2026-11-29 decision (OpenRouterSettings.providerText). A blanket 'no row text in logs' rule would conflict with it.
- Pseudonymous ids (actor.id, organization.id) on every span and log are an explicit design choice (SessionLookup.port.ts:82-85, SessionIdentity.adapter.ts:63-72). Treating person ids as sensitive would reverse it.
- The schema-first standard (SF rules) and the Effect v4 S.Redacted/S.RedactedFromValue API were not re-read for this census. Whether Opaque structs with Redacted fields keep their make/encode ergonomics is not verified.

## Not checked

- Whether Alchemy (Cloudflare.state()) stores resource props and stack outputs in the clear or encrypted: this affects the Access emails, SignInSecret and the shown test password.
- Whether productionToken.value (GitHub.stack.ts:218, Cloudflare.ApiToken) is Redacted.
- The browser telemetry exporter (apps/inventory/src/web/lib/Telemetry.layer.ts): whether Effect.fn spans for BetterAuthClient.signIn record arguments or failures with the payload.
- packages/access/host/src/internal/storage.ts `unreachable` body: I assumed it logs the whole failure like catalog's twin, but did not read it.
- apps/model/src/SignIn.layer.ts and apps/inventory/src/server/Settings.config.ts openings (outside this area; listed only as consumers).
- OpenRouter.test-layer.ts, OpenRouter.metrics.ts, OpenRouter.schema.ts beyond the access, prompt and trouble sections (ModelStatus and the troubleOf mapping were not read in full).
- packages/kernel/src/Terms.vocab.ts and Terms.rules.ts, Role.schema.ts, Storage.errors.ts beyond the field scan; they hold no personal values by their names.
- packages/infra/src/TurboCache.rules.ts beyond the token generics; packages/infra/src/Stage.schema.ts beyond the email, password and personal-stage sections.
- Test fixtures in packages/*/test beyond the rg for Redacted, Snapshot and not.toContain: no toMatchSnapshot exists in this area. Synthetic secrets in tests were not reviewed for realism.
- @effect/ai-openrouter internals beyond OpenRouterClient's bearerToken use of Redacted (does it log request bodies? not checked).
- Better Auth library internals (its own logger with logLevel, whether it logs emails on failed sign-in): not checked. The host options' logger config lives in access/host AuthOptions.config.ts, outside this area.
- Dropped from the list under the cap: per-variable rows for each GitHub.Secret (grouped into one), each test's Redacted.make fixture, and AuthEndpoint/RoutePath (templates, not sensitive).
