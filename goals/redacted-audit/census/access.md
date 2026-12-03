---
type: Reference
title: "Sensitive values: access"
description: "What the 2026-12-03 census read in access: each sensitive value, where it is declared, who needs it clear and where it could leave as text. A reader's report, not yet a verdict."
about: goals/redacted-audit
---

# Sensitive values: access

Read on 2026-12-03 at main `1fdb0268` by one reader of the census run; a claim marked as a leak was traced by
that reader, and [the critic](critic.md) re-read some. Nothing here is a verdict.

Scope as the reader stated it: packages/access (contract, domain, host, web): accounts, sessions, sign-in, sign-up, test accounts, people, audit lines. Also AccountEmail and SignUpEmail traced through the whole repository, and the Better Auth driver and kernel values that feed the area, where they cross into it.

Counts: email: 10 sites (AccountEmail and 7 carriers, SignUpEmail, the SIGN_UP list, EmailToFind, the typed form email, the driver AuthEmail). AccountEmail: 25 TypeScript files, 84 references repository-wide (13 source files, the rest tests). SignUpEmail: 5 files, 31 references. password: 6 (2 of them already Redacted at the boundary and then unwrapped). secret: 1 (BETTER_AUTH_SECRET, unwrapped in the driver). name: 2 (DisplayName, 49 files and 173 references, shared by person and organization names; SignUpForm.name). typed-text: 1 (Activity.detail). token: 1 (session cookie and token, which no app code reads). ip-ua: 1. other: 2 (the raw D1 failure log, the BetterAuthRefused log). url: 1. person-id: 1. Actual leaks found today: 0. Possible: 4 (storage.ts:29/57 driver failure logs, a SIGN_UP ConfigError text, an HttpApi payload decode echo, the BetterAuthRefused provider sentence in browser logs).

## Already redacted

- packages/access/host/src/Auth.config.ts:88 SigningSecret (BETTER_AUTH_SECRET): optionalSecret() = S.Redacted(S.String) decoded to Option<Redacted<NonBlankSecret>> and read through Config.schema at :126. Unwrapped later in the driver; see the sites list.
- packages/access/host/src/Auth.config.ts:92 OptionalStagePassword (TEST_ACCOUNT_PASSWORD): the same optionalSecret over StagePassword (:44), read at :130. Unwrapped at packages/access/host/src/SignIn.route.ts:75 with O.map(settings.testAccountPassword, Redacted.value).
- packages/access/web/src/SignIn/SignIn.form.ts:102 PasswordField and :104 NewPasswordField: S.RedactedFromValue over the typed box text. SignInForm.password and SignUpForm.password are Redacted after decode, then unwrapped at :120 (toCredentials) and :145 (toNewAccount).
- packages/drivers/better-auth/src/BetterAuth.config.ts:68 BetterAuthSettings.secret: S.Redacted(S.String). This is outside the area but receives the access secret.
- Tests already assert on Redacted: packages/access/web/test/SignIn/SignIn.form.test.ts:1036-1048 (Redacted.isRedacted on both forms' passwords) and packages/access/host/test/AuthSettings.property.test.ts:153-258.
- Not Redacted but kept out of sinks by design: packages/foundation/primitive/observability/src/Logging.ts:201-222 logReporter writes only a refusal's tag, never its reason, and Cause.pretty for a defect. packages/kernel/src/Member.schema.ts:164 Member.annotations puts only actor.id, actor.role and organization.id on spans and logs (used at packages/access/host/src/SessionIdentity.adapter.ts:64-72 and SessionLookup.adapter.ts:74). effect/http/Headers CurrentRedactedNames (node_modules/effect/src/http/Headers.ts:724) redacts authorization, cookie and set-cookie by default.
- Effect.fn spans do not record arguments (node_modules/effect/src/internal/effect.ts:1434-1530 only names the span), so Effect.fn("People.accountByEmail")(email) and Effect.fn("Session.signInAs")(credentials) put no argument on a span.

## Sites

### 1. AccountEmail

- Kind: email
- Declared at: packages/access/contract/src/values/AccountEmail.value.ts:19
- Held as: S.String with a 254-character limit and a pattern check, plus S.brand("AccountEmail"). A plain branded string that prints in the clear.
- Consumers: Repository-wide TypeScript: 25 files, 84 references (rg -c over packages and apps). That is 13 source files, the rest tests, plus docs and explorations YAML that only mention the name. Source consumers: SessionState.read.ts:52, Person.value.ts:47, EmailToFind.value.ts:31, TestAccount.value.ts:25 (contract); SignedInUser.value.ts:26, AddPerson.rules.ts:19, PeopleStore.port.ts:151/230, AccessState.memory.ts:39/72 (domain); PeopleStore.adapter.ts:78/202, MemberDirectory.adapter.ts:39, TestAccounts.config.ts:126 (host); SessionView.value.ts:24 (web). Outside access, only tests use it: apps/inventory/test/web/support/page.ts and apps/inventory/test/server/People.slow.test.ts.
- Needs the clear value: Shown on screen: the account menu through SessionView, the People table through PeopleTable.atoms.ts:54-56 and PeopleTable.component.tsx:64, and the test-account buttons. Sent to the browser over the HTTP contract in SessionState, Person and TestAccount. Bound as an SQL parameter in D1 at PeopleStore.adapter.ts:80 (WHERE lower(email) = ${email}). Compared at web Session.atoms.ts:82-112 (emailOf, O.contains) and as a HashMap key in AccessState.memory.ts:72.
- Sinks: (1) Interpolated into a sentence at packages/access/domain/src/People/AddPerson.rules.ts:22 (`Nobody has signed up with ${email} yet.`). That sentence becomes AddPersonProblem.problem, is returned in a 200 to the admin's browser and is shown under the email box. It is the admin's own typed text and is not logged. (2) Possible: packages/access/host/src/internal/storage.ts:29 logs the raw SqlError from findUser (readRefused "People.accountByEmail") with Effect.logWarning. Whether a D1 error message carries the bound parameter was not checked. (3) Possible: a SchemaError on the request or rows becomes Invariant(`${query}: ...`) at storage.ts:43, and the value is not included. Not found in any log, span, Activity record or snapshot. The access tests have no snapshots.
- Reader's suggestion: Make it S.RedactedFromValue(the checked and branded string) under the same name, so the decoded side is Redacted<AccountEmail> and the wire still carries the clear string. Unwrap with Redacted.value only at the sinks that need it: the SQL bind in PeopleStore.adapter, the React cell or table value, and the AddPersonProblem sentence (or drop the email from that sentence). Redacted is Equal and Hash by value (node_modules/effect/src/Redacted.ts:215-221), so the HashMap key and O.contains keep working.
- Cost: medium: 13 source files and about 12 test files build or compare it. The OpenAPI document (contract/test/AccessOpenApi.test.ts) and the mutants file (contract/mutants/mutants.json) may need regenerating. The SQL bind and the React cells need explicit unwraps.

### 2. SignUpEmail

- Kind: email
- Declared at: packages/access/domain/src/Session/values/SignUpEmail.value.ts:16
- Held as: S.Trim, then toLowerCase, then S.brand("SignUpEmail"). A plain branded string.
- Consumers: 5 TypeScript files, 31 references: SignUpEmail.value.ts, SignUpRule.value.ts:41/65/68, SignUp.rules.ts:28-30, host AuthOptions.config.ts:196/321, and domain/test/SignUp.test.ts (12). Docs mention it in goals/module-kinds-everywhere/PLAN.md, goals/defaults-at-boundaries/VERDICTS.md and goals/package-quality-loop/held.md.
- Needs the clear value: Compared only: A.contains(emails, email) in SignUpRule.allows (SignUpRule.value.ts:68). It is decoded from Better Auth's user.email in the user-create hook (AuthOptions.config.ts:321) and never sent anywhere.
- Sinks: None found. The hook fails with HookRefused carrying the fixed signUpClosedMessage, not the email (AuthOptions.config.ts:323).
- Reader's suggestion: It is a comparison key that never needs printing, so S.RedactedFromValue(SignUpEmail) is a natural fit. Redacted's Equal by value keeps A.contains working.
- Cost: small: 3 source files and 1 test file.

### 3. SignUpInvited.emails (SIGN_UP setting)

- Kind: email
- Declared at: packages/access/domain/src/Session/values/SignUpRule.value.ts:40
- Held as: S.Array(SignUpEmail), read from the SIGN_UP environment setting through Config.schema(SignUpSetting, "SIGN_UP") at packages/access/host/src/Auth.config.ts:133. A plain string list.
- Consumers: SignUpRule.allows and offer (SignUpRule.value.ts:64-75), SignUpSetting.value.ts:39-55 (encode and decode), Auth.config.ts:133-134, SignIn.route.ts:72.
- Needs the clear value: Compared with the new account's email. Only the open, closed or invited verdict reaches the browser (offer → SignInFeatures.signUp), never the list.
- Sinks: Possible: when SIGN_UP fails to decode, the ConfigError or SchemaIssue text may quote the setting value, and with it the invited emails, at Worker start. Not checked. SignUpSetting.value.ts:46's own message is fixed text.
- Reader's suggestion: Covered by making SignUpEmail Redacted. Alternatively read SIGN_UP as Config.redacted and decode it inside, so a decode error never quotes it.
- Cost: small

### 4. EmailToFind (admin types it on Add person)

- Kind: email
- Declared at: packages/access/contract/src/People/values/EmailToFind.value.ts:29
- Held as: S.Trim, then toLowerCase, then S.decodeTo(AccountEmail). A plain branded string, sent as the AddPerson request body field (People.payload.ts:26).
- Consumers: People.payload.ts:14/26/40, web AddPerson.form.ts:55, domain People.handler.ts:94-95 (accountByEmail, noAccount). About 2 source and 3 test files.
- Needs the clear value: Sent over HTTP from the browser to the server and looked up in D1.
- Sinks: AddPerson.rules.ts:22 sentence, as for AccountEmail. Possible: an HttpApi payload decode failure may echo the typed value in a 400 body or log, because Effect v4 schema issue text can include the actual value. Not checked.
- Reader's suggestion: Inherits the change if AccountEmail becomes RedactedFromValue, because it decodes to AccountEmail.
- Cost: small

### 5. SignedInUser.email

- Kind: email
- Declared at: packages/access/domain/src/Session/values/SignedInUser.value.ts:26
- Held as: AccountEmail (plain brand)
- Consumers: host internal/signedIn.ts:31 (built from AuthSession.email), domain Session.handler.ts (sessionState), SessionLookup.adapter.ts, SessionIdentity.adapter.ts:122.
- Needs the clear value: Copied into SessionState for the browser's account menu.
- Sinks: None found. Only ids reach spans and logs (Member.annotations).
- Reader's suggestion: Inherits the AccountEmail change.
- Cost: small

### 6. SessionState email (ready and no-organization cases)

- Kind: email
- Declared at: packages/access/contract/src/Session/SessionState.read.ts:52
- Held as: AccountEmail (plain brand) on the wire
- Consumers: web SessionView.value.ts:24/81/90, Session.atoms.ts:82-112/199-204, SessionDecode.rules.ts:19, and web tests (Schemas.property.test.ts, Session.storedKeys.test.ts).
- Needs the clear value: Sent to the browser and shown in the account menu. The web compares it to detect an account change (Session.atoms.ts:92/112).
- Sinks: None found in the web code. Possible: web/lib/Failures.layer.ts and Telemetry.layer.ts report causes from the browser, but no access code logs a SessionState. Not checked in apps/inventory.
- Reader's suggestion: With RedactedFromValue the wire is unchanged (the encoded side stays a string). The atoms would compare Redacted values, which are Equal by value.
- Cost: small

### 7. Person.email (People list)

- Kind: email
- Declared at: packages/access/contract/src/People/values/Person.value.ts:47
- Held as: AccountEmail, null read as none (plain)
- Consumers: host PeopleStore.adapter.ts:62-90 (SELECT u.email), web PeopleTable.atoms.ts:54-57, PeopleTable.component.tsx:63-77, People tests.
- Needs the clear value: Shown in the People table. Its value() and title() functions sort, filter and set the tooltip on the clear string. PeopleTable.component.tsx:77 checks O.isSome(person.email) to offer a role choice.
- Sinks: None found. A DOM title attribute is on screen, which is legitimate.
- Reader's suggestion: Inherits the change. The table column's value and title functions take Redacted.value.
- Cost: small

### 8. Test-account emails: TestAccount.email, SeededAccount.email, MemberDirectory AccountRow.email

- Kind: email
- Declared at: packages/access/contract/src/Session/values/TestAccount.value.ts:25; packages/access/host/src/TestAccounts.config.ts:126; packages/access/host/src/MemberDirectory.adapter.ts:39
- Held as: AccountEmail (plain). The seed values are fictional *.test addresses written in the repository (TestAccounts.config.ts:150-188).
- Consumers: SessionIdentity.adapter.ts:105-116, SignIn.screen.tsx:268, the app CLI seed (seededAccounts), and tests.
- Needs the clear value: Shown on the sign-in page's one-click buttons and used to sign in.
- Sinks: None. The values are public fixtures.
- Reader's suggestion: Inherits the AccountEmail type. There is no privacy need of its own.
- Cost: small

### 9. Typed sign-in and sign-up email (BrowserEmail, EmailField) to driver Credentials.email and NewAccount.email

- Kind: email
- Declared at: packages/access/web/src/SignIn/SignIn.form.ts:73 (BrowserEmail), :98 (EmailField); packages/drivers/better-auth/src/BetterAuthClient.schema.ts:32/57
- Held as: Plain S.String. Not an AccountEmail.
- Consumers: SignIn.form.ts:113/120/136/145, SignIn.screen.tsx:72-77 (the form value copied between forms), the driver's BetterAuthClient.service.ts:105-117.
- Needs the clear value: Sent to Better Auth's /sign-in/email and /sign-up/email.
- Sinks: None found in access. A TanStack form's state holds it as plain text. Whether useSavedProgress or browser storage persists the sign-in form was not checked.
- Reader's suggestion: Could be RedactedFromValue in the form schema, like the password, and unwrapped in toCredentials and toNewAccount.
- Cost: small

### 10. AuthEmail and AuthSession.email (driver)

- Kind: email
- Declared at: packages/drivers/better-auth/src/BetterAuth.schema.ts:88 (AuthEmail), :117 (session email)
- Held as: Plain S.String with a pattern. A duplicate of AccountEmail's rule, without the brand.
- Consumers: host internal/signedIn.ts:31 copies it into SignedInUser.email. The driver itself says it never logs an email (BetterAuth.service.ts:7, :237).
- Needs the clear value: Read from Better Auth's session.
- Sinks: None found. The driver internals are outside the area and were not checked in depth.
- Reader's suggestion: Make the decision once for AuthEmail too, or the access value becomes Redacted while its source stays clear.
- Cost: small

### 11. Driver Credentials.password and NewAccount.password (after SignInForm.toCredentials / SignUpForm.toNewAccount)

- Kind: password
- Declared at: packages/drivers/better-auth/src/BetterAuthClient.schema.ts:33/58; unwrapped at packages/access/web/src/SignIn/SignIn.form.ts:120 and :145
- Held as: Typed (a plain string). The description reads "The password as typed, never logged".
- Consumers: web Session.browser.ts:191 signInAs(account: Credentials.Encoded) and :232 signInWithPassword, SignIn.screen.tsx:268 (the test-account password), the driver's BetterAuthClient.service.ts:105-117.
- Needs the clear value: Sent once to Better Auth's sign-in or sign-up endpoint.
- Sinks: No sink found. The Effect.fn spans do not record arguments. Session.browser.ts:197/211 log the BetterAuthRefused, not the credentials.
- Reader's suggestion: Make Credentials.password and NewAccount.password S.RedactedFromValue(Typed) in the driver, and unwrap only inside the client call (BetterAuthClient.service.ts:109/117). The access forms then pass the Redacted through instead of unwrapping at SignIn.form.ts:120/145.
- Cost: small: the driver schema, 2 form helpers, 2 Session.browser signatures and the tests that call Redacted.value.

### 12. Typed password in the sign-in boxes (TanStack form state)

- Kind: password
- Declared at: packages/access/web/src/SignIn/SignIn.screen.tsx:72/77 (setFieldValue copies), :149-203 (the password AppFields)
- Held as: A plain string in the form state, decoded to Redacted only on submit.
- Consumers: SignIn.screen.tsx only
- Needs the clear value: The input box value.
- Sinks: None found. Whether a saved-progress or form-state persistence helper writes it to storage was not checked.
- Reader's suggestion: No change to the type. Confirm the form state is never persisted or logged.
- Cost: small

### 13. TestAccountsOffer.password and the testAccountPassword constant

- Kind: password
- Declared at: packages/access/contract/src/Session/values/TestAccountsOffer.value.ts:22; packages/access/host/src/TestAccounts.config.ts:31
- Held as: Plain S.String, 1 to 128 characters. The constant is the repository's public local password.
- Consumers: SessionIdentity.adapter.ts:116 sends it to the browser in SignInFeatures. SignIn.screen.tsx:239 shows it, :268 signs in with it. Auth.config.ts:45 (the StagePassword filter) and SignIn.route.ts:76 (passwordToVerify repository) use the constant.
- Needs the clear value: Shown on the local sign-in page by design. It is offered only when TEST_ACCOUNT_PASSWORD is unset (SessionIdentity.adapter.ts:111), and is written in the README.
- Sinks: Sent over HTTP and rendered, intentionally. Not a secret.
- Reader's suggestion: Leave it clear, or wrap it with an explicit unwrap at the render. It is a deliberate public value.
- Cost: small

### 14. Stage test-account password after unwrapping (passwordToVerify input.stage)

- Kind: password
- Declared at: packages/access/domain/src/Session/StagePassword.rules.ts:43; unwrapped at packages/access/host/src/SignIn.route.ts:75
- Held as: O.Option<string> (plain), unwrapped from Config Redacted.
- Consumers: StagePassword.rules.ts (comparison with the typed and repository passwords), SignIn.route.ts:73-78, domain/test/StagePassword.test.ts
- Needs the clear value: Compared with the typed password, and its result handed to Better Auth's verifyPassword.
- Sinks: None found. The rule's @example docs use a placeholder.
- Reader's suggestion: Keep it Redacted into the rule and compare with Redacted.value inside passwordToVerify, or use Redacted.makeEquivalence. Unwrap only for verifyPassword.
- Cost: small

### 15. Typed password and stored hash in the Better Auth verify hook (AuthOptionsInput.passwordToVerify)

- Kind: password
- Declared at: packages/access/host/src/AuthOptions.config.ts:201 (type), :230 (verify({ hash, password }))
- Held as: Plain string (Better Auth's callback signature)
- Consumers: AuthOptions.config.ts:229-238 only
- Needs the clear value: Better Auth's verifyPassword needs the clear password and hash.
- Sinks: None. A rejection is AuthCallRejected({ call }) only (AuthOptions.config.ts:114-144), which deliberately carries neither the rejection nor what was sent.
- Reader's suggestion: The type could be (typed: Redacted<string>) => O.Option<Redacted<string>>, wrapped at the hook's edge. The library callback forces plain strings at the edge.
- Cost: small

### 16. BETTER_AUTH_SECRET after the driver unwraps it (ResolvedAuth.secret, then AuthOptionsInput.secret)

- Kind: secret
- Declared at: packages/drivers/better-auth/src/BetterAuth.service.ts:61 (secret: string), unwrapped at :178; packages/access/host/src/AuthOptions.config.ts:188 (secret: string), passed at SignIn.route.ts:65 and set at AuthOptions.config.ts:218
- Held as: Plain string after the Redacted config
- Consumers: SignIn.route.ts:58-65, AuthOptions.config.ts:186-218, and the model Worker (apps/model/src/SignIn.layer.ts, per the comment at AuthOptions.config.ts:210; not opened).
- Needs the clear value: Better Auth's options object needs the clear secret.
- Sinks: None found. The authOptions(...) object holds it in the clear, and if that object were ever logged, JSON.stringify'd or failed into an error it would print. No such site was found.
- Reader's suggestion: Keep it Redacted through ResolvedAuth and AuthOptionsInput, and unwrap only inside authOptions() where the BetterAuthOptions literal is built.
- Cost: small: the driver type plus 2 access call sites. It touches the driver package.

### 17. DisplayName (a person's name and also an organization's name)

- Kind: name
- Declared at: packages/kernel/src/Text.schema.ts:21
- Held as: Plain S.String, 1 to 200 characters, not blank. One schema for both people and organizations.
- Consumers: 49 files, 173 references repository-wide (packages and apps TypeScript). In access: Person.name (Person.value.ts:41), Member.name (kernel Member.schema.ts:117), Activity.actorName (kernel Activity.schema.ts:62), PeopleChange names (domain internal/peopleAudit.ts:53-62), Account.name, SeededAccount.name, AccountRow.name/organizationName, Membership and OrganizationChoice names, AuditTrail.actorName (contract Activity/AuditTrail.read.ts:38).
- Needs the clear value: Shown on screen (People, Activity, account menu). Stored in D1 (user.name, member.name, activity.actorName). Sent to the browser. The member name is copied from the user at join (AuthOptions.config.ts:381).
- Sinks: (1) Error reason: LastAdmin.reason = lastAdminSentence names the person and the organization (domain/src/People/LastAdmin.rules.ts:78, People.handler.ts:173/203). It is sent as a 409 body. The log reporter writes only the tag (Logging.ts:215), so it is not logged. (2) AddPersonProblem.problem names them (AddPerson.rules.ts:39-41) and goes to the admin's browser. (3) The Activity record: detail = `${name} as ${role}` and similar (peopleAudit.ts:86-88), with actorName = actor.name (People.handler.ts:54), stored in D1 and shown on the Activity screen by design.
- Reader's suggestion: Split DisplayName into PersonName and OrganizationName before deciding. Whether a person's name is Redacted, and whether audit details and refusal sentences may carry it, is a product decision.
- Cost: large: 49 files. It is the actor's name in every Activity line, in catalog too.

### 18. SignUpForm.name to NewAccount.name

- Kind: name
- Declared at: packages/access/web/src/SignIn/SignIn.form.ts:134; driver BetterAuthClient.schema.ts:56
- Held as: Plain trimmed string
- Consumers: SignIn.form.ts:145, the driver's signUp.email
- Needs the clear value: Sent to Better Auth and stored as user.name.
- Sinks: None found
- Reader's suggestion: Follows the DisplayName decision.
- Cost: small

### 19. Activity.detail (the People audit line's sentence)

- Kind: typed-text
- Declared at: packages/kernel/src/Activity.schema.ts:75; built at packages/access/domain/src/internal/peopleAudit.ts:86-88
- Held as: Plain S.String, at most 4000 characters
- Consumers: People.handler.ts:98/162/194, host PeopleStore.adapter writes it, AuditTrailStore.adapter reads it, web AuditEvents table
- Needs the clear value: The audit record shown on the Activity screen.
- Sinks: Stored in D1 and shown on screen (the Activity record) by design. Not logged.
- Reader's suggestion: Keep it clear. It is the record's purpose. Decide whether names belong in detail at all, or whether it should name the member by id and join the name on read.
- Cost: medium

### 20. Session cookie and session token

- Kind: token
- Declared at: apps/inventory/migrations/0001_init.sql:21 (session.token column, owned by Better Auth); the request Headers passed to packages/access/host/src/SessionLookup.adapter.ts:47 and converted at internal/signedIn.ts:59 (webHeadersOf)
- Held as: No app schema. effect Headers (cookie redacted by default), then a Fetch Headers (not redacted) for Better Auth.
- Consumers: SessionLookup.adapter.ts:50, SessionIdentity.adapter.ts:62/121, internal/signedIn.ts:59
- Needs the clear value: Better Auth reads the cookie to find the session.
- Sinks: None found. Only the page-member header (MemberKey, an id) is read. The cookie is never decoded into an app value, and the session token never leaves Better Auth.
- Reader's suggestion: No schema change. Add a check that no app code reads the cookie or token, and that the Fetch Headers from webHeadersOf is never logged.
- Cost: small

### 21. Visitor IP and user agent

- Kind: ip-ua
- Declared at: packages/access/host/src/AuthOptions.config.ts:305 (ipAddressHeaders cf-connecting-ip); stored in apps/inventory/migrations/0001_init.sql:21 session.ipAddress and session.userAgent
- Held as: No app schema. Better Auth writes them, for rate limits and session rows.
- Consumers: Better Auth only, within access. apps/inventory/src/server/AddressLimit.service.ts:127 reads cf-connecting-ip (outside the area).
- Needs the clear value: Better Auth counts rate limits per address.
- Sinks: None in access. The sign-in guard logs only http.origin and http.sec_fetch_site (SignIn.route.ts:129-130 via kernel SameOrigin.middleware.ts:146), and those are checked against known shapes.
- Reader's suggestion: No access change. Check AddressLimit.service.ts in the apps lane.
- Cost: small

### 22. Stored password hash and unused OAuth tokens (account table)

- Kind: password
- Declared at: apps/inventory/migrations/0001_init.sql:23 (account.password, accessToken, refreshToken, idToken)
- Held as: No app schema. Better Auth owns the table, and no OAuth provider is configured.
- Consumers: Better Auth only. The hash reaches the verify hook at AuthOptions.config.ts:230.
- Needs the clear value: verifyPassword
- Sinks: None found
- Reader's suggestion: No app schema to change. Keep it unread.
- Cost: small

### 23. Raw driver failure logged by readRefused and writeRefused (storage.ts unreachable)

- Kind: other
- Declared at: packages/access/host/src/internal/storage.ts:29 (Effect.logWarning("The records could not be reached", failure)), :57 (Invariant message `${write}: ${failure.message}`)
- Held as: An SqlError or D1Error (cause: S.Defect with includeStack, packages/drivers/d1/src/D1.errors.ts:59) logged whole.
- Consumers: Every access store read and write: People.list, one, accountByEmail, add, setRole, remove, the member directory and the audit trail.
- Needs the clear value: Diagnosis of a D1 outage.
- Sinks: Possible: a D1 or SQLite error text or an encode-stage SchemaError (whose v4 message may quote the value being written, such as a name, an email or an audit detail) reaches a Warn log line or a defect's Invariant message. No demonstrated case.
- Reader's suggestion: Log only the stage, the statement index and the error tag, not the whole failure or its message. Or check that D1 errors never carry bound values.
- Cost: small: one file. The pattern may repeat in catalog.

### 24. BetterAuthRefused logged in the browser on sign-in-as

- Kind: other
- Declared at: packages/access/web/src/Session/Session.browser.ts:197 and :211 (Effect.logWarning(message, refused or failure))
- Held as: BetterAuthRefused { status, code, sentence: Better Auth's own text } (packages/drivers/better-auth/src/BetterAuthClient.schema.ts:107-120)
- Consumers: Session.browser.ts signInAs only
- Needs the clear value: Diagnosis
- Sinks: Browser log, and the browser telemetry reporter if it exports logs (apps/inventory/src/web/lib/Telemetry.layer.ts, not checked). The provider sentence is normally a code phrase, not the email.
- Reader's suggestion: Log the code and status, not the provider sentence, or keep sentence as is after confirming Better Auth never echoes the email.
- Cost: small

### 25. EndedSession.at (the page address kept when a session ends)

- Kind: url
- Declared at: packages/access/web/src/Session/Session.browser.ts:104
- Held as: Plain S.String in tab sessionStorage (tabStorage)
- Consumers: Session.browser.ts only
- Needs the clear value: Return the person to the page they left.
- Sinks: Browser storage for this tab only. A query string may carry typed search text.
- Reader's suggestion: Low priority. Store the path without the query, or accept it as is.
- Cost: small

### 26. MemberId, UserId and actor ids on spans and logs

- Kind: person-id
- Declared at: packages/kernel/src/Member.schema.ts:164-168 (Member.annotations); packages/access/host/src/AuthOptions.config.ts:155-157 (StoredMembershipUnreadable.member, a row id, logged)
- Held as: Plain branded ids, put on every span and log line inside a request by design.
- Consumers: SessionIdentity.adapter.ts:64-72, SessionLookup.adapter.ts:74, AccessTest.test-layer.ts:80-87
- Needs the clear value: Tracing and refusal lines name who acted, and docs/standards/errors.md relies on it.
- Sinks: Span attributes and log annotations, intentionally. They are pseudonymous ids, not names or emails (comment at SessionIdentity.adapter.ts:63).
- Reader's suggestion: Keep them clear. Record that pseudonymous ids are allowed in telemetry and names and emails are not.
- Cost: small

## Tensions

- The wire contract: SessionState, Person, TestAccount and AddPerson send emails to and from the browser in the clear by design. S.RedactedFromValue keeps the encoded side a plain string, but a bare S.Redacted(S.String) JSON-encodes per its options (node_modules/effect/src/Schema.ts:16815, disallowJsonEncode). The OpenAPI document is pinned by contract/test/AccessOpenApi.test.ts, and Person.value.ts:53 records that annotations must not change it.
- SQL: AccountEmail is the Request of SqlSchema.findOneOption and is bound as a parameter (PeopleStore.adapter.ts:77-81). A Redacted value would need an explicit unwrap or an encode step before binding.
- Better Auth's APIs take plain strings: options.secret (AuthOptions.config.ts:218), the password verify hook (:230), user.email in the create hook (:317), and the client's signIn and signUp bodies (driver BetterAuthClient.service.ts:109/117). Each needs an unwrap at the library edge.
- A recorded design names values in sentences: AddPerson.rules.ts:15 says the noAccount problem names the email "as the lookup read it", and lastAdminSentence names the person and the organization (LastAdmin.rules.ts:78). Redacting them changes the words the admin reads, which is a product decision under CLAUDE.md ("Product decisions are Benjamin's").
- The audit record must say who did what. Activity.actorName and the detail sentences (peopleAudit.ts:86-88) store names in D1 and show them on the Activity screen by design. Redacting names fights that record's purpose.
- DisplayName is one schema for person and organization names, used in 49 files including catalog Activity lines. A Redacted person name needs a split first.
- Screens: the React cells and the data-grid column value() and title() functions (PeopleTable.atoms.ts:54-56) sort, filter and title on the clear string. Every render site needs Redacted.value.
- The test-account password is public on purpose: it is written in the README, shown on the local sign-in page and sent in SignInFeatures (SessionIdentity.adapter.ts:116, SignIn.screen.tsx:239). Wrapping it gains nothing.
- Tests build emails with AccountEmail.make("...@example.test") in about 12 test files and compare them with assert.strictEqual. Redacted is Equal by value (Redacted.ts:218), but strictEqual on two Redacted instances fails, so those assertions would need Equal.equals or an unwrap.

## Not checked

- Effect v4 SchemaIssue and ConfigError text: whether a failed decode of SIGN_UP, BETTER_AUTH_SECRET, TEST_ACCOUNT_PASSWORD or an HttpApi payload quotes the value in a log line or a 400 body. Not run, not read in effect/src.
- Whether D1 or SQLite error messages (SqlError, D1Error cause) carry bound parameter values. This decides whether storage.ts:29/57 really leak.
- apps/inventory web telemetry and Failures reporters (Telemetry.layer.ts:59, Failures.layer.ts:103): whether browser log lines, including Session.browser.ts:197/211, are exported off the device.
- Whether TanStack form state or useSavedProgress persists the sign-in or sign-up boxes (email, name, password) to browser storage.
- apps/model/src/SignIn.layer.ts (the second Better Auth construction that gets the secret), named only in a comment.
- The internals of packages/drivers/better-auth beyond the schema fields listed (its spans and logs, asked(), and the hook error mapping), and packages/drivers/d1.
- apps/inventory/src/server/AddressLimit.service.ts (IP handling) and any HTTP request-logging middleware in apps/inventory, both outside the area.
- The explorations, goals and archives YAML and Markdown that mention AccountEmail (about 40 files): counted but not reviewed. They hold names of types, not values.
- packages/access/contract/mutants/mutants.json (9 AccountEmail references): mutation-testing output, not reviewed.
- Dropped as low value: OrganizationNameField, Membership and OrganizationChoice (organization names, not person data); HookRefused.message (a fixed sentence); Invariant messages with fixed text; StoredMembershipUnreadable (a row id only); AccessState.memory.ts (a test double keyed by email); the access test fixtures (fictional *.test addresses, no snapshot files under packages/access).
- Nothing needs Benjamin from this census itself. The questions it shapes, for the orchestrator to ask: (1) whether person names (DisplayName split into PersonName and OrganizationName) become Redacted, and whether refusal sentences and audit details may keep naming people; (2) whether AccountEmail becomes RedactedFromValue across the contract, with the wire kept plain; (3) whether the driver should keep BETTER_AUTH_SECRET and Credentials.password Redacted up to the Better Auth call.
