---
type: Goal
title: "better-auth-api"
description: "The site's BetterAuth service is built on Alchemy's Better Auth and exposes its api, and every access-host adapter that wrote Better Auth's tables by hand calls that api, so one store holds Better Auth's records on every stage."
status: active
from: explorations/ideal-architecture
---

# Better Auth's api for the access host

Opened by Benjamin's decision by dialog on 2026-12-09:
[server-side auth operations go through Better Auth's api](../../explorations/ideal-architecture/decisions/2026-12-09-server-auth-operations-go-through-better-auth-api.md),
on a driver [built on Alchemy's Better Auth now](../../explorations/ideal-architecture/decisions/2026-12-09-the-site-driver-is-built-on-alchemy-better-auth-now.md).

## Objective

The site's `BetterAuth` service (`packages/drivers/better-auth/src/BetterAuth.service.ts`) is built on
`@alchemy.run/better-auth`'s instance and exposes its `api`. The access host stops writing Better Auth's tables
(`user`, `member`, `organization`, `team`, `teamMember`, `organizationRole`, `apikey`) with its own Drizzle and calls
Better Auth's endpoints instead, so Better Auth's hooks, plugins and permission rules see every write, and a stage
whose authentication store is PostgreSQL holds one copy of those records. The integration trial serves `/organization/update`,
which it closes today, and staging's move to PostgreSQL (better-auth-plugins, step 20) applies with one store.

## Where the work starts

Read on `origin/main` at `a0b7cbcf4`, 2026-12-09.

- The `BetterAuthShape` (`BetterAuth.service.ts`, line 479) has `handle`, `endpoint`, `session`, `publicOrigin` and
  `mcpBearer`. `BetterAuth.layer` builds `betterAuth` from `better-auth/minimal` (line 606). It reads `auth.api` only
  to list routes for spans; nobody outside the driver can call it.
- The model Worker already runs Alchemy's instance: `apps/model/src/SignIn.layer.ts` builds `AlchemyBetterAuth({...})`
  with `migrate: false` over `authDatabaseOver`, Alchemy's `Drizzle` Database Layer on the site's D1 binding with the
  access host's `authAdapterOptions` (`transaction: false`). It exposes only `session` (`BetterAuth.sessionsOnly`).
- Better Auth's organization endpoints split in two
  (`node_modules/better-auth/dist/plugins/organization/routes/`, 1.7.29). `addMember`, `createTeam`, `removeTeam`
  and `updateOrganization` run from the server with no session. `updateMemberRole`, `removeMember`, `updateTeam`,
  `addTeamMember`, `removeTeamMember`, `createOrgRole`, `listMembers` and `listOrganizationTeams` require the
  person's headers and run Better Auth's own role check.
- `AuthOptions.config.ts` (line 572) disables `/update-user`, `/organization/remove-member`, `/organization/leave` and
  `/organization/delete` site-wide: activity rows name their member through a foreign key, so a deleted member or
  organization is refused once anyone has done anything.
- The integration trial (`TrialSignIn.route.ts`, `browserPaths`) answers 404 for every path outside its list, which
  holds neither `/api/auth/organization/update` nor `/api/auth/organization/delete`. Pull request 1520 keeps that list
  for staging on PostgreSQL.

## What each adapter becomes

Each write below is replaced by the endpoint named, called through the driver's `api`. Our audit line beside it
(the `activity` table) stays ours. "Stays ours" names a write Better Auth has no endpoint for, with the reason.

| Adapter | Write today | Becomes |
| --- | --- | --- |
| `PeopleStore.adapter.ts` (319 lines) | `add`: insert `member` (on conflict nothing) with a `PersonAdded` line | `api.addMember` (server, no session); `AlreadyMember` from Better Auth's `MEMBER_ALREADY_EXISTS` refusal |
| | `setRole`: update `member.role`, guarded so the last admin keeps the role, with `RoleChanged` lines | `api.updateMemberRole` (the acting person's headers, after our policy allows). The last-admin guard stays in the domain rule and is checked before the call |
| | `remove`: keep the row, set `userId` to null and stamp `removedAt`, with `PersonRemoved` | Stays ours: Better Auth's `removeMember` deletes the row, and activity and imports point at it ([decision](decisions/2026-12-09-removing-a-member-stays-our-own-write.md)) |
| | `find`, `list`, `accountByEmail`: reads of `member` and `user` | Read through Better Auth's adapter on the same Database |
| `GroupStore.adapter.ts` (516) | `createTeam`: insert `team` | `api.createTeam` (server) |
| | `renameTeam`: update `team.name` | `api.updateTeam` (headers) |
| | `deleteTeam`: delete `team` | `api.removeTeam` (server) |
| | `addMember`, `removeMember`: insert or delete `teamMember` | `api.addTeamMember`, `api.removeTeamMember` (headers) |
| | `defineRole`: insert `organizationRole` (on conflict nothing) | `api.createOrgRole` (headers); a role that exists answers Better Auth's refusal, read as `DefinedRoleRefused` |
| | `grant`, `revoke`: update `member.definedRole` | Stays ours: `definedRole` is our own field on `member`, and no endpoint writes an additional member field. Better Auth's own model would store the role in `member.role` as a list, which changes every read of the three roles |
| | `listTeams`, `listRoles`, `listGrants` | Read through Better Auth's adapter on the same Database; `api.listOrgRoles` serves `listRoles` with headers |
| `MemberDirectory.adapter.ts` (231) | None: reads `member`, `user`, `organization` | Reads through Better Auth's adapter on the same Database. `actorFor`, `organizationsOf` and `testAccounts` read across organizations by user, which no session-scoped endpoint serves |
| `DirectoryHandoff.adapter.ts` (419) | `closeMembership`: through `accessHandlers.removePerson` | Follows `PeopleStore`'s port; nothing of its own to change |
| | `memberAlreadyRemoved`, `directoryActor`: read `member` | Read through Better Auth's adapter (`BetterAuth.adapter` and `MemberDirectory`) |
| | `relinkRemoved`: raw D1 `UPDATE member SET userId, removedAt=NULL` | Stays ours: it re-links the kept row so `member.id` is unchanged; `api.addMember` would make a new member with a new id |
| | `grantDirectoryViewer`: atomic D1 `UPDATE member SET role = 'viewer'` + `activity` insert | Stays ours: the SCIM directory actor (`mem_directory`) has `userId IS NULL` and no Better Auth session, while `api.updateMemberRole` requires acting-person headers ([decision](decisions/2026-12-10-directory-handoff-role-grant-stays-ours.md)) |
| | `directoryLink` reads and writes (Postgres pool and Better Auth's adapter) | Stays ours: our own plugin table, already written through Better Auth's adapter in the SCIM hooks |
| `ApiKeyItems.adapter.ts` (211) | None: it already calls `verifyApiKey`, from an `api: unknown` decoded by the `KeyApi` schema | `api.verifyApiKey` typed from the driver; `KeyApi` and its decode go |
| `ReaderPreferences.adapter.ts` | `change`: update `user.language` | `api.updateUser` with the person's headers, `language` declared as an additional field ([decision](decisions/2026-12-09-the-readers-language-goes-through-update-user.md)) |
| `internal/recoveryActivity.ts` | `resetAuthenticator`: raw PostgreSQL CTE `UPDATE "user" SET "twoFactorEnabled"=false` | Stays ours: Better Auth's two-factor plugin has no operator-initiated recovery endpoint, and one PostgreSQL CTE carries the atomic authority, idempotency, revocation and recovery-record invariant ([decision](decisions/2026-12-11-account-recovery-user-write-stays-ours.md)) |

The app's own tables stay ours and keep their Drizzle: `activity`, the catalog's and the import's tables,
`directoryLink`, and every other table Better Auth does not declare.

## Non-goals

- No new plugin or capability: better-auth-plugins owns those and closes on its HTTP proofs.
- No change to the browser client, the session's decoded shape, the MCP bearer check or the secret policy, except
  where they move onto Alchemy's instance unchanged.
- No production cutover. Staging's apply is the rehearsal better-auth-plugins step 20 already names.
- No change to who may do what: the access domain's policy decides; Better Auth's role check must agree with it, never
  widen it.

## Constraints

- **Schema first.** Each port starts from the schema of the endpoint's answer and refusal as the adapter reads them,
  then the `Context.Service` contract (the driver's `api`, the port unchanged where it can be), then the adapter.
- **The ports keep their shapes.** `PeopleStore`, `GroupStore`, `MemberDirectory` and their domain callers do not
  change, so the access domain's tests keep passing as written. A test stand-in for the driver gives `api` from
  Alchemy's `Memory` Database Layer.
- **Same Database as today.** D1 on every ordinary stage. PostgreSQL through Hyperdrive or Neon on a stage that
  chooses it, through the stage setting pull request 1520 adds. Decision I3 (`migrate: false`, migrations written by
  hand) stands: the site uses the model Worker's `Drizzle` Layer
  ([decision](decisions/2026-12-09-the-site-uses-the-model-workers-drizzle-layer.md)).
- **Every Better Auth boundary runs on the hook runtime**
  ([decision](decisions/2026-12-09-auth-callbacks-run-on-a-managed-runtime.md)). Hooks, `databaseHooks`, the organization
  after-hooks, `sendEmail`-style callbacks and background tasks run on one dedicated `ManagedRuntime` per isolate
  (`ManagedRuntime.make(layer)`), whose Layer carries the tracer, the logger and the settings; each request's
  database is provided from that request's context at the boundary
  ([decision](decisions/2026-12-09-the-hook-runtime-is-per-isolate-with-the-request-database.md)). A hook `yield*`s its services and
  is spanned and logged. Today `hook` (`BetterAuth.hook.ts`, line 86) runs a bare `Effect.runPromise` with
  `R = never`, and the SDK logger a hand-captured `logContext` (`AuthOptions.config.ts`, lines 461 and 522). This
  refines part 4 of the 2026-11-26 decision and does not supersede it.
- **Every refusal is typed.** `BetterAuthApiError` is mapped at the adapter into the port's own refusals
  (`LastAdmin`, `AlreadyMember`, `DefinedRoleRefused`, `GroupNotFound`, `StorageUnavailable`); no `APIError` reaches
  the domain.
- **Hosted CI is the check** while the workstation's compute limit holds. Each pull request of this goal names
  `goals/better-auth-api`.

## Benjamin's answers

He answered the seven open questions of the first version of this SPEC by dialog on 2026-12-09, each with the
recommended option, gave one direction in chat (the hook runtime, under Constraints), and answered the question it
raised by dialog.

1. **Which Database Layer the site uses.** Answered: "The model Worker's Drizzle Layer, migrate: false". Alchemy's
   `Drizzle` Layer over the D1 binding (`authDatabaseOver`), as on the model Worker; I3 stands.
   [Decision](decisions/2026-12-09-the-site-uses-the-model-workers-drizzle-layer.md)
2. **Whose headers a session-scoped endpoint gets.** Answered: "The acting person's headers, after our policy
   allows". [Decision](decisions/2026-12-09-session-scoped-endpoints-get-the-acting-persons-headers.md)
3. **Removing a member.** Answered: "Keep our removal, named as ours".
   [Decision](decisions/2026-12-09-removing-a-member-stays-our-own-write.md)
4. **`/organization/delete` in the trial.** Answered: "Reopen /organization/update; delete stays off until an
   organization's records can be kept". [Decision](decisions/2026-12-09-the-trial-reopens-organization-update-only.md)
5. **Where the reads go.** Answered: "Through Better Auth's adapter on the same Database".
   [Decision](decisions/2026-12-09-reads-go-through-better-auths-adapter.md)
6. **The reader's language on `user`.** Answered: "api.updateUser with the person's headers, language as an
   additional field". [Decision](decisions/2026-12-09-the-readers-language-goes-through-update-user.md)
7. **Audit lines.** Answered: "Written in Better Auth's organization after-hooks".
   [Decision](decisions/2026-12-09-audit-lines-are-written-in-organization-after-hooks.md)
8. **Where a hook gets its database.** Answered: "Isolate runtime + request DB". One `ManagedRuntime` per isolate
   holds the tracer, logger and settings; each request's database (the D1 binding or its PostgreSQL pool) is provided
   from that request's context at the hook boundary, so no pool leaks across requests.
   [Decision](decisions/2026-12-09-the-hook-runtime-is-per-isolate-with-the-request-database.md)

## Acceptance

- [ ] The site's `BetterAuth.layer` builds Alchemy's `BetterAuth` on the same Database as today and exposes `api`:
  the driver's tests and `bun run beep app auth schema --check` pass in hosted CI.
- [ ] No file of `packages/access/host/src` writes `user`, `member`, `organization`, `team`, `teamMember`,
  `organizationRole` or `apikey` with Drizzle or raw SQL, except the writes this SPEC names as ours, each with its
  reason in a comment: a check of `bun run check` (a law or a lint) says so in hosted CI.
- [ ] The access host's tests, and better-auth-plugins' hosted plugin suite, pass in hosted CI with the ports.
- [ ] The integration trial serves `/organization/update` again, and `/organization/delete` stays off site-wide
  ([decision](decisions/2026-12-09-the-trial-reopens-organization-update-only.md)), proved by the hosted integration workflow with a receipt in `history/`.
- [ ] Staging moves to PostgreSQL with one store (better-auth-plugins step 20), its route list no longer limited,
  with stable identifiers read before and after, in a receipt in `history/`.
- [ ] Every Better Auth hook and callback runs on the hook runtime: the driver's tests show a hook reading a service
  and the request's database, and a hosted trace shows a hook's span, in hosted CI.

## Decisions

- This goal's own decisions: the eight answers above and [the hook runtime](decisions/2026-12-09-auth-callbacks-run-on-a-managed-runtime.md).
- [AccountRecovery keeps its atomic raw SQL user write as a named exception](decisions/2026-12-11-account-recovery-user-write-stays-ours.md).
- [Server-side auth operations go through Better Auth's api; a new goal now, step 20 waits](../../explorations/ideal-architecture/decisions/2026-12-09-server-auth-operations-go-through-better-auth-api.md).
- [The site's driver is built on Alchemy's Better Auth now](../../explorations/ideal-architecture/decisions/2026-12-09-the-site-driver-is-built-on-alchemy-better-auth-now.md).
- [Better Auth: Alchemy's package at move 2, the driver stays the seam](../../explorations/ideal-architecture/DECISIONS.md) (2026-11-26), whose part 2 this goal carries out for the site; its I3 (`migrate: false`) stands.
