---
type: Guide
title: Sign-in
description: How sign-in, sessions, organizations and roles are wired (Better Auth on D1), how development opens signed in, the People page, its settings, how it stays fast, how to change the schema, and what is not done.
tags: [security, cloudflare]
status: draft
---

# Sign-in

Better Auth 1.7.30 (pinned) handles sign-up, sign-in, sign-out, sessions and organizations. Handlers do not know it
exists: they read `CurrentActor` and call `requireRole`, as before. The rules it meets, each with its check, are in
[the sign-in standard](standards/sign-in.md).

## How a request gets its actor

```
browser ── cookie inventory.session_token ──> Worker
  /api/auth/*  -> SignInRoute (@inventory/access-host/SignIn, on @beep/better-auth): our cross-site check, then Better Auth's handler
                  (sign-up, sign-in, sign-out, organizations). Never versioned: Better Auth's own contract.
  /api/v1/*    -> HttpApi: SameOrigin, then the Identity middleware
                  = SessionIdentityLive (@inventory/access-host/SessionIdentity)
                    Better Auth getSession(cookie) -> { userId, email, activeOrganizationId }
                    Members.findByUser(userId, activeOrganizationId) -> Member { id, name, role, organization }
                    no session or no membership -> NotSignedIn (401) with a sentence
                    x-page-member names another member than the session's -> NotSignedIn (401)
  /api/v1/identity/session -> who is signed in, as whom, and what the sign-in page offers: always a 200
```

- **One cookie for every tab.** A browser's tabs share the session cookie, so a sign-in, a sign-out or a switch of
  organization in one tab changes who the others' requests act as. Each request of the app's API client names the
  member its page is for (`x-page-member`, `pageMemberHeader` in `@inventory/access-contract/Access.contract`), and the
  server refuses it when the session's member is another; the page then asks who is signed in, and is left for a
  fresh one unless it is the person's own switch. Each tab also tells the others through localStorage
  (`inventory:signed-in-changed`) and asks again when it is shown after being hidden.
- **Identity is the id.** `CurrentActor.id` (the member: one user in one organization) and the session's user id
  are who someone is. Display names are never compared for permissions: a rule such as "nobody approves their own
  count" compares ids. Better Auth's `update-user` is off (`disabledPaths` in `packages/access/host/src/AuthOptions.config.ts`), so
  nobody renames themselves through the API either.
- **Organizations and roles are the app's own.** Better Auth's organization plugin uses the existing `organization`
  and `member` tables, and its roles are `admin`, `editor` and `viewer` (`packages/access/host/src/AuthOptions.config.ts`). `admin`
  holds the plugin's owner permissions (change roles, add members); `editor` and `viewer` hold none. What an editor
  may do and a viewer may not is `requireRole` in the handlers. `member.role` keeps its CHECK constraint, so no other
  role can be stored. Leaving and deleting an organization are off. People are added, changed and removed by the
  access model, once an operator has set up the organization; until then the People page can only be read. Removing a
  member is our own write (`packages/access/host/src/MemberRowStore.adapter.ts`): the row stays, with `userId` emptied and `removedAt` set, because the audit trail, the
  imports and the decisions they made point at it; every read of members skips a removed one.
- **The active organization** is on the session. A new session opens in the person's earliest membership; the
  organization picker at the top of the sidebar switches with the plugin's `set-active`, which checks membership
  on the server. A refused switch
  clears the active organization (Better Auth's behaviour); the person then acts in their earliest one.
- **The browser** (`@inventory/access-web/Session/Session.atoms`, set up through `Session/Session.runtime` by the app's `src/web/Runtime/Session.runtime.ts`) asks once per page load: `GET /api/v1/identity/session` answers status,
  email, actor, organizations and the sign-in features, held by the `session` atom (never asked again on its own).
  At the first read, the atom starts loading the shared session decoder on the installed page runtime alongside the
  request. The decoder reads the response text through the session contract. A signed-out visit logs no failed request.
  Signing in or switching organization asks the session again,
  and every read is kept per member and organization, so the screens start from nothing for the new one; signing out
  lets every read go and reloads the page, so nothing the previous person saw stays in memory. `SignedIn` shows
  the sign-in screen, the words that somebody has to add the person to an organization, or the app.
- **Development opens signed in.** In a development build, when the session answer says nobody is signed in and
  offers test accounts, the `developmentSignIn` atom (`src/web/Shell/Shell.atoms.ts`) signs in as the first of them
  (Dana Whitfield) through Better Auth's `signIn.email` with the shared password: a real session cookie, no click.
  The user menu at the foot of the sidebar lists the others under "Sign in as a test account": a click signs out,
  signs in as that account and reloads. Signing out marks the tab (`sessionStorage`), so that tab then shows the
  sign-in page instead of signing in again. A production build has no such branch (`import.meta.env.DEV` is false
  there), and `TEST_ACCOUNTS` is off there, so it always shows the sign-in page.
- **Drawn at once, loaded when needed.** For a browser that was not signed in last time (a hint in local storage
  that grants nothing), the sign-in page is drawn with the first paint, before the session answer; the test accounts
  appear with the answer. Better Auth's browser client (14 kB gzip) is imported with `import()` only when a person
  signs in, switches or signs out, so the first page does not carry it: the screens ask `betterAuthClient` of
  `@beep/better-auth/Client`, which gives each call as an Effect and fetches the client the first time one runs. Measured with
  Lighthouse on a phone: mobile Performance 76 for a sign-in page drawn only after the answer, 97 drawn at once.
- **`HeaderIdentity`** in `@inventory/access-host/AccessTest` (a header names the member) is for tests only. It is marked pure, the Worker never
  provides it, and `bun run build` fails if it appears in the Worker bundle (`build identity`, `apps/inventory/cli/src/commands/Build/Identity.command.ts`).
- **Better Auth's Test Utils** (`withTestUtils` in `@inventory/access-host/AccessTest`) is for a test's own construction of Better
  Auth only: `(await auth.$context).test` makes and saves users, organizations and members, and opens a session for a user with no
  password (`getAuthHeaders`, `login`). `packages/access/host/test/AuthOptions.slow.test.ts` builds its user and session that way. It opens
  a session for anyone, so `build identity` refuses a Worker bundle that carries it, by a string only the plugin's code holds
  (`testUtilsMarker` in `apps/inventory/src/build/ProductionIdentity.rules.ts`).
- **Better Auth's own API reference.** A development build adds Better Auth's `openAPI` plugin (`withAuthReference`,
  `packages/access/host/src/AuthReference.config.ts`; `signIn`'s `apiReference`), so `/api/auth/open-api/generate-schema` serves
  Better Auth's OpenAPI document, and the reference page at `/api/v1/docs` offers it as "Authentication" beside "Inventory API".
  The two documents stay apart (both define a `Member` schema) and each keeps its own base, `/api/v1` and `/api/auth`. Better
  Auth's own HTML page at `/api/auth/reference` stays closed (404): it would load Scalar from a CDN. The document names the
  session cookie Better Auth really sets (`inventory.session_token`, `__Secure-` over https) as its one security scheme, in place
  of the generator's `apiKeyCookie` and bearer schemes, which no installed plugin reads. A production build serves neither the
  page nor the document: `/api/auth/open-api/generate-schema` answers 404 there, since publishing Better Auth's routes has not
  been decided.

## Settings

Read in `src/server/Settings.config.ts` (`authSettings`), from the same ConfigProvider as every other setting; valid values
are in `.dev.vars.example`.

| Variable | Default | What it does |
| --- | --- | --- |
| `BETTER_AUTH_SECRET` | none: `bun run dev` writes one into `.dev.vars` | Signs the session cookies (redacted; at least 32 characters, `openssl rand -base64 32`). A production build refuses to start without it; a development one makes a random one per start and says so |
| `BETTER_AUTH_URL` | unset: each request's origin | The deployed address. When set: the one trusted origin, the cross-site check's own origin behind a proxy, and Secure cookies exactly when it is `https:` |
| `PWNED_PASSWORD_CHECK` | on in production, off in development | Refuses a new password found in known breaches (Have I Been Pwned). Fails closed: a sign-up is refused while the service cannot be reached |
| `TEST_ACCOUNTS` | on in development, off in production | Offers the seeded test accounts in one click; only accounts the database holds are offered |
| `TEST_ACCOUNT_PASSWORD` | unset | Secret. A deployed test or preview stage's own password for its test accounts, minted by its stack. Set, it opens them, the password written in the repository is refused for every account, and no test account is offered in one click (`packages/access/domain/src/Session/StagePassword.rules.ts`) |
| `SIGN_UP` | closed in production, open in development | Who may make an account: `open`, `closed`, or the emails that may, separated by commas. Closed, the sign-in page offers no sign-up and `POST /api/auth/sign-up/email` answers 403 for anyone not named. The person named makes an account, then waits until an admin adds them or an operator founds an organization for them (decision "infra I8"; `packages/access/domain/src/Session/SignUp.rules.ts`) |
| `DISCORD_CLIENT_ID` and `DISCORD_CLIENT_SECRET` | unset | Set both to configure Discord. Blank or missing values leave the provider off. The session reports only `features.discord`. |
| `AUTH_OPERATOR_EMAILS` | unset: nobody; `priya@example-works.test` under `bun run dev` and `bun run start` | The emails of the named operators, separated by commas, the same way `SIGN_UP` names accounts. An operator may remove a second factor, end sessions, ban or unban, and sign in as a person for one hour. An organization's admin is not an operator by that role. Setting a password, creating or removing an account, and changing a role or membership through the Admin plugin are closed |

### Discord accounts

The sign-in page shows **Sign in with Discord** when both Discord settings are present.
Discord must verify the email address. New accounts follow `SIGN_UP`. A matching email address
alone cannot connect Discord to an existing account. Sign in to that account first, then open
**Settings → Security → Linked sign-ins** and choose **Connect Discord**. Once linked, Discord
appears in the list and the button disappears. Google and Microsoft keep their [verified-address rule](../decisions/2026-12-05-google-and-microsoft-open-a-verified-account-only.md).

Before rolling out Discord, verify that the site Worker receives both settings and that the stage’s
callback is registered with Discord. Before disabling Discord or rolling back to a version without
it, check for accounts whose only sign-in method is Discord. Those people lose access when the
provider disappears. Help them set up and verify another sign-in method while Discord still works.

## Individual demo workspaces

A reviewer starts from a private email. Opening the page removes the link fragment before the app starts. Opening
the page alone consumes nothing. **Open my workspace** spends the proof, waits for the new organization and its
first member to be visible, then signs in through Better Auth. A browser that already has a session keeps that
session. Open the email in a private window or sign out first.

On first use, the reviewer can add a passkey or skip it. The website checks that the active member matches the
receipt before offering the food sample. An existing upload, another workspace or a different page cancels the
offer. The reviewer still confirms the three items. Later visits use the passkey or **Email me a sign-in link**.
The account and saved items survive the end of a Purchasing exercise.

Deleting the review workspace is different. The invitation and every outstanding link expire with
the workspace. **Email me a sign-in link** still sends a fresh link to the same approved address
for the verified account. It signs the reviewer in with no organization selected. It cannot recreate
the workspace or start a sample import. The operator cannot reissue the invitation to that account.

### Enabling a review site

The D1 website needs its own HTTPS `BETTER_AUTH_URL`, a private model binding, a verified operator named in
`AUTH_OPERATOR_EMAILS` and one private Worker secret, `DEMO_MAIL`. The secret contains a JSON object with the
exact site `origin`, a Resend sending `key`, a verified sender address `from` and a nonempty array of approved
`recipients`. Keep this value in the deployment's secret store. Leave it out of source, preview build inputs,
screenshots and logs. The PostgreSQL trial has its own mail settings.

A preview accepts only the provider's `delivered` test inbox and its labeled variants. Every address must also be
in that site's exact list. A copied origin, a different inbox on a preview or malformed settings keep the feature
off. A release does not turn it on. Disable the binding to remove these routes and new passkey sign-ins on the
site. Existing accounts, credentials, and sessions remain.

### Production review settings

Keep both review secrets unset during account verification. While `PROFILE_VERIFICATION_MAIL` is present,
the production stack ignores the review pair. Verify the operator's account through Profile and confirm that
it is verified and active before approving the switch. The operator can impersonate users.

After separate approval, remove the verification setting and supply one address in `AUTH_OPERATOR_EMAILS`
and the restricted mailbox in `DEMO_MAIL` through the production environment. Deploy through the protected
release workflow. Both Workers receive the same operator address. Only the website receives the mailbox.
A missing half, multiple operators or a mailbox for another origin leaves both review settings unbound.
Check the deployed bindings and sign in again before testing. Issuing a link sends email immediately.
Use synthetic recipients for rehearsal and obtain approval before issuing real invitations.

To disable review access, remove both settings and redeploy. Check that neither Worker has the operator
binding and the website has no review mailbox. Review existing sessions separately.

### Issuing and returning

All four operations are same-origin POSTs below `/api/auth/demo`. Use the signed-in operator's own session to
issue or revoke. The site decides the workspace, member and role. A reviewer cannot select an account or attach
the invitation to an existing catalog.

| Operation | Input | Result |
| --- | --- | --- |
| `issue` | `email` | Sends one seven-day invitation to an approved unused address. Reissuing replaces the previous unclaimed proof. |
| `revoke` | `email` | Cancels an unclaimed invitation. A claimed account remains in place. |
| `redeem` | `ticket` | Spends a link once. A live workspace reuses its founding decision. A fresh link after deletion opens only the account. |
| `request` | `email` | Gives the same response for every valid address. A claimed, eligible account can receive one ten-minute link per minute. |

The emailed link itself proves access to the mailbox. Anyone given an unused link can use it as the named
reviewer. Keep it private. For an unclaimed expired link ask the operator to reissue it. After a claim, including
an interrupted workspace setup, request a sign-in link. Only the origin-bound digest of a pending proof is kept
in the ledger. The response for a live workspace contains the signed-in member key and first-use flag. After deletion it returns only `accountOnly: true`.

## Security settings

| Setting | Value | Evidence |
| --- | --- | --- |
| Password hashing | scrypt, Better Auth's default; in workerd it runs on `node:crypto` (`nodejs_compat`) | no hashing code of ours |
| Password length | 12 to 128 | test "refuses a short password" |
| Session cookie | `inventory.session_token`, HttpOnly, SameSite=Lax, Path=/, 7 days; production: `__Secure-` prefix and Secure | tests check HttpOnly and SameSite, and a production build's `__Secure-` and Secure; `curl -I` on `bun run start` |
| Session expiry | 7 days, extended once a day while used; no cookie cache, so sign-out applies at once in every tab | test "signs out, and the session ends at once" |
| CSRF and origins | our cross-site check first (`RequestSource.allows` from `@inventory/kernel/SameOrigin`, as on the API), then Better Auth's origin, callback and Fetch Metadata checks, on even under test (`disableOriginCheck: false`); trusted origins from `BETTER_AUTH_URL` | test "refuses sign-in and sign-out sent from another site, and a foreign callback address" |
| Rate limits | stored in D1 (`rateLimit` table; Workers keep no memory between isolates), per address from `cf-connecting-ip`: sign-in 10 a minute, sign-up 5 a minute, the rest 100 a minute | test "limits sign-in attempts" (the 11th is 429) |
| The coarse limit in front | a Cloudflare rate-limit binding (`ABUSE_LIMIT`), checked before Better Auth is reached (`src/server/AddressLimit.service.ts`): about 30 a minute for each address over sign-in, sign-up and the three endpoints that ask a model, then the app's own 429 (`TooManyRequests`). The limits in the row above stay behind it and are the exact ones; when the binding itself fails the request goes on to them | `test/server/AddressLimit.test.ts`, `AddressLimit.slow.test.ts` (a refused sign-in never reaches Better Auth; another address signs in) |
| Breached passwords | Have I Been Pwned at sign-up and password change, behind `PWNED_PASSWORD_CHECK`; only the first five characters of the SHA-1 hash leave the Worker | `test/server/Pwned.test.ts` (off: never called; on and unreachable: refused), `Pwned.live.test.ts` (the real service, run every time by `test:live`) |
| Usage telemetry | off (`telemetry: { enabled: false }`): it reports to Better Auth's servers | `packages/access/host/src/AuthOptions.config.ts` |
| Tracing | Better Auth's own instrumentation does nothing inside a Worker, so every call into it is an Effect span: `BetterAuth.handle` (SDK route template or `unknown`, HTTP method, and status) and `BetterAuth.session` | `@beep/better-auth` (`BetterAuth.service.ts`) |
| Changing one's own name or picture | off: `POST /api/auth/update-user` answers 404 (`disabledPaths`) | test "refuses a rename through Better Auth's update-user" |
| Headers | the API's security headers apply to `/api/auth/*` too | `curl -I` on `bun run start` |

## Keeping it fast

Better Auth's performance guide, item by item:

- **Indexes**: every lookup it names is indexed (part 1 of `migrations/20261118191225_0001_init/migration.sql`), and
  `test/server/AuthIndexes.slow.test.ts`
  asks D1's planner that each one uses its index.
- **Background tasks**: `advanced.backgroundTasks` hands work after the answer (rate-limit updates, cleanup) to the
  Worker's `waitUntil` (`src/server/worker.main.ts`).
- **The session is fetched once** per page load and cached on the client (above).
- **The cookie cache is off**: every request reads the session row, so a revoked session ends at once. A cookie
  cache would save that one D1 read per request and keep a revoked session working until it expires;
  `{ enabled: true, maxAge: 60 }` accepts up to a minute of that. A production choice, written beside the setting.
- **Database joins** are enabled in both Workers. The site uses `better-auth/minimal` with the relations-v2 Drizzle adapter.
  The model Worker uses Alchemy's Better Auth Drizzle layer to read the same cookie on the same D1 database.

## Better Auth on Drizzle

Both adapters use the eight tables and relations declared in `access-host` over a Promise-based `drizzle-orm/d1`
connection. The schema command uses full Better Auth for its migration planner. The schema diff test compares the
declarations with Better Auth's expected columns. The index on `member(userId, createdAt)` and its query-plan test
belong to step 12 of the [Drizzle plan](../goals/drizzle/PLAN.md).

## Agents act for a person

An agent (a model's tool loop, or rules) runs on the server inside `asAgent(AgentRun.make({ agent, maxRole }))`
(`asAgent` and `AgentRun` in `@inventory/kernel`):

- It acts for the signed-in person: `CurrentActor` stays that person, so every query is scoped to their
  organization. Nothing in a payload can name another person or organization.
- It never exceeds them: `requireRole(minimum)` checks the person's role and the run's `maxRole`, and refuses with
  `Forbidden` (403) naming whichever is short, never the person. An agent meant only to propose runs with
  `maxRole: "viewer"`.
- It is named: every activity line written inside a run carries `agent` beside the person (`activity.agent` in
  `migrations/20261118191225_0001_init/migration.sql`); the Activity page shows the agent beside the person's name.

In the catalog's model the cap is in the actor a command receives. The model Worker serves the table assistant's
tools behind `agentSession` (`apps/model/src/Session.layer.ts`), which passes the signed-in member through `throughAgent`
(`packages/catalog/domain/src/Actor/Actor.context.ts`), the one place an actor with an agent is made. Its `role` is the
lower of the person's role and the run's `maxRole`, so each command's own check of the role holds the agent too. The
person's own role stays beside the agent as `personRole`, which is what a recorded suggestion says of its asker. The
catalog's MCP server (`apps/model/src/CatalogMcp.layer.ts`) is not behind it: it acts as the member alone, names no agent
and exposes two reads. Put it behind `agentSession` before it exposes a command. Tests:
`apps/model/test/AgentSession.test.ts` and `packages/catalog/domain/test/ThroughAgent.test.ts`.

The table assistant is the example (`packages/catalog/domain/src/Assistant/Assistant.handler.ts`): it runs as "Table assistant", at most a viewer,
because it changes only the person's view; a model's answer writes one audit line, "Asked for a view", naming the
agent beside the person, and an answer from the rules writes nothing. Tests: `packages/kernel/test/Kernel.test.ts` (both caps)
and `test/server/Assistant.slow.test.ts`. An agent outside this Worker (a separate process calling the API with its own
credential) is not covered.

## Changing the schema (a plugin, a field)

Better Auth's command line cannot reach D1, so its tables are migrations like any other:

1. Change `packages/access/host/src/AuthOptions.config.ts` (add the plugin, or a field under `additionalFields`).
2. `bun run beep app auth schema` applies `migrations/` to an in-memory SQLite database and prints what Better Auth still
   needs, as SQL. It needs Node 22.18 or newer.
3. Before any data has to be kept, put the output into `migrations/20261118191225_0001_init/migration.sql` (part 1 holds Better Auth's
   tables, part 2 the shared `organization` and `member`), then `bun run db:reset`. Once a database holds rows that
   must stay, save it as the next migration, `migrations/<UTC time, 14 digits>_<name>/migration.sql`, instead: a line marked UNSAFE is a required column on a
   table that already has rows, so add it nullable and fill existing rows in the same file.
4. `bun run check:full`: `test/server/AuthSchema.slow.test.ts` (on D1, with the migrations applied) fails while
   anything is missing. It also fails when a new Better Auth wants a table or a column the migrations do not make,
   which is why `better-auth` is held and moved by hand (`bun run beep deps update` says how).
   `bun run beep app auth schema --check` says the same in a second, without D1.

Run `bun run beep app auth schema --store postgres --check` for the integration store. It starts a temporary PostgreSQL cluster on a private socket, applies each checked-in migration, and compares Better Auth's plugin requirements with the resulting database and Drizzle declarations. A missing column or an outdated snapshot fails the check. The cluster closes when the command finishes.

Better Auth's tables come first in `20261118191225_0001_init/migration.sql`, because `member.userId` references `user`.

Staging can move its Better Auth tables to PostgreSQL by a deploy phase, `STAGING_AUTH_STORE` (`D1`, `Standby` or
`Postgres`). `bun run beep app auth store copy` copies them from D1 into the empty Neon store in one transaction, and
`bun run beep app auth store readback [--bound]` compares the two stores by counts, ids and digests and refuses on any
difference except differing values in transient `rateLimit` (its count and ids are still compared). Because D1 is read
table by table over HTTP with no write lock, a pre-switch readback is a quiet-window observation rather than a
standalone cutover gate; the authoritative check is `readback --bound` after both Workers bind PostgreSQL and stop
writing to D1, paired with a sign-in check before persisting `Postgres`. Both print ids, counts and digests only. The
order of the deploys, the readbacks and the rollback is in
[the step's history](../goals/better-auth-plugins/history/2026-12-09-staging-postgres-cutover.md).

## Test accounts and a deployed database

The accounts are listed once, in `packages/access/host/src/TestAccounts.config.ts`. `seeds/accounts.sql` (written by
`bun cli/src/bin.main.ts db accounts > seeds/accounts.sql`) adds a user and a password for each seeded person, and makes
Dana a viewer in Sample Supply so switching can be seen. `bun run dev` applies it after the migrations. It is not a
migration, so production's database has no accounts: the first person signs up, an operator founds their
organization, and its admin adds others.

A deployed test or preview stage is seeded with the same accounts and gets a password of its own for them
(`TEST_ACCOUNT_PASSWORD`, minted by the stack). There the password above opens nothing, sign-up is closed, and the
sign-in page offers no account in one click: whoever deployed the stage has the password and types it.

## Turnstile on the integration stage

Paused: no deployments until further notice. When they resume, deploy the Resend inbox trial using the [hosted trial procedure](../goals/auth-provider-foundations/history/2026-12-04-hosted-trial.md).
On the first apply, leave `AUTH_INTEGRATION_TURNSTILE_HOST` unset. Read the hostname from the deployed site's
`url` output and set `AUTH_INTEGRATION_TURNSTILE_HOST` to that hostname without the scheme or path. Apply the
same Alchemy stage again. It creates a managed widget for that hostname and binds its verification secret to the website.

Set `AUTH_INTEGRATION_TURNSTILE_SITE_KEY` to the second apply's public `authTurnstileSiteKey` output. Run
`bun run beep app auth trial` with the same hostname and the other trial settings. The command reads the widget
and both Workers through Distilled. It checks the hostname, pre-clearance setting, public key and secret binding
before allowing fixture preparation. Record this provider readback separately from any browser challenge or
sign-in result. Retain the public site key so the teardown check can confirm the widget is gone.

## Checking it by hand

Set `inventory_origin` to the HTTPS origin `bun run dev` prints, then sign in and read the session.

```sh
curl -c jar -H "origin: $inventory_origin" -H 'content-type: application/json' \
  -d '{"email":"priya@example-works.test","password":"local-test-password"}' "$inventory_origin/api/auth/sign-in/email"
curl -b jar "$inventory_origin/api/v1/identity/me"
```

A request without the cookie gets `{"_tag":"NotSignedIn",...}` (401).

## Not done

- Demo invitations create an individual workspace. Adding an existing account to a shared organization still goes
  through the People page. An invitation cannot grant membership there.
- No way for a person to change their own name or picture (`update-user` is off). An admin can change it in the
  database.
- Agents outside this Worker: no tokens, grants or approval flow for an agent that calls the API from elsewhere.
- Better Auth's sign-in answer also carries the session token in its JSON body. The token alone is not accepted (the
  cookie is signed and no bearer plugin is installed), but it is visible to scripts on the page at that moment.
- The rate-limit counter reads, then writes (D1 has no interactive transactions), so a burst of parallel requests can
  pass the limit by a few.
- `member.name` is still stored (the plugin fills it from the user); reads use the user's current name.
