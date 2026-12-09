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
whose authentication store is PostgreSQL holds one copy of those records. The integration trial serves the routes it
closes today, and staging's move to PostgreSQL (better-auth-plugins, step 20) applies with one store.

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
| | `setRole`: update `member.role`, guarded so the last admin keeps the role, with `RoleChanged` lines | `api.updateMemberRole` (needs the acting person's headers: open question 2). The last-admin guard stays in the domain rule and is checked before the call |
| | `remove`: keep the row, set `userId` to null and stamp `removedAt`, with `PersonRemoved` | Stays ours: Better Auth's `removeMember` deletes the row, and activity and imports point at it (open question 3) |
| | `find`, `list`, `accountByEmail`: reads of `member` and `user` | Read from the store Better Auth writes (open question 5) |
| `GroupStore.adapter.ts` (516) | `createTeam`: insert `team` | `api.createTeam` (server) |
| | `renameTeam`: update `team.name` | `api.updateTeam` (headers) |
| | `deleteTeam`: delete `team` | `api.removeTeam` (server) |
| | `addMember`, `removeMember`: insert or delete `teamMember` | `api.addTeamMember`, `api.removeTeamMember` (headers) |
| | `defineRole`: insert `organizationRole` (on conflict nothing) | `api.createOrgRole` (headers); a role that exists answers Better Auth's refusal, read as `DefinedRoleRefused` |
| | `grant`, `revoke`: update `member.definedRole` | Stays ours: `definedRole` is our own field on `member`, and no endpoint writes an additional member field. Better Auth's own model would store the role in `member.role` as a list, which changes every read of the three roles |
| | `listTeams`, `listRoles`, `listGrants` | Read from the store Better Auth writes (open question 5); `api.listOrgRoles` serves `listRoles` with headers |
| `MemberDirectory.adapter.ts` (231) | None: reads `member`, `user`, `organization` | Reads from the store Better Auth writes (open question 5). `actorFor`, `organizationsOf` and `testAccounts` read across organizations by user, which no session-scoped endpoint serves |
| `DirectoryHandoff.adapter.ts` (419) | `closeMembership`, `openMembership`: through `accessHandlers.removePerson` and `changeRole` | Follow `PeopleStore`'s port; nothing of their own to change |
| | `relinkRemoved`: raw D1 `UPDATE member SET userId, removedAt=NULL` | Stays ours: it re-links the kept row so the member id is unchanged; `addMember` would make a new member with a new id |
| | `directoryLink` reads and writes (Postgres pool and Better Auth's adapter) | Stays ours: our own plugin table, already written through Better Auth's adapter in the SCIM hooks |
| `ApiKeyItems.adapter.ts` (211) | None: it already calls `verifyApiKey`, from an `api: unknown` decoded by the `KeyApi` schema | `api.verifyApiKey` typed from the driver; `KeyApi` and its decode go |
| `ReaderPreferences.adapter.ts` | `change`: update `user.language` | Open question 6: the preference stays ours, but its column is on Better Auth's `user` table |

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
  hand) stands unless Benjamin answers open question 1 otherwise.
- **Every refusal is typed.** `BetterAuthApiError` is mapped at the adapter into the port's own refusals
  (`LastAdmin`, `AlreadyMember`, `DefinedRoleRefused`, `GroupNotFound`, `StorageUnavailable`); no `APIError` reaches
  the domain.
- **Hosted CI is the check** while the workstation's compute limit holds. Each pull request of this goal names
  `goals/better-auth-api`.

## Open questions, Benjamin's

1. **Which Database Layer the site uses.** Alchemy's `CloudflareD1` Layer reads the Worker's binding through
   `Cloudflare.D1.QueryDatabaseBinding` and offers deploy-time migrations; the model Worker instead uses Alchemy's
   `Drizzle` Layer over the binding (`authDatabaseOver`) with `migrate: false`. Options: "The model Worker's Drizzle
   Layer, migrate: false" (recommended: same adapter options and hand-written migrations as today, I3 stands);
   "CloudflareD1 Layer, migrate: false"; "CloudflareD1 with Alchemy's migrations" (reverses I3).
2. **Whose headers a session-scoped endpoint gets.** `updateMemberRole`, `updateTeam`, `addTeamMember`,
   `removeTeamMember` and `createOrgRole` need a session and run Better Auth's own role check. Options: "The acting
   person's headers, after our policy allows" (recommended: both checks must pass, so Better Auth never widens
   access); "Server-only endpoints, keep our own write where none exists"; "A service session for the server".
3. **Removing a member.** Ours keeps the row (unlinks the account, stamps `removedAt`); Better Auth's `removeMember`
   deletes it. Options: "Keep our removal, named as ours" (recommended: activity and imports point at the row);
   "`removeMember` with a before-hook that unlinks instead of deleting"; "Delete, and move activity off the foreign
   key".
4. **`/organization/delete` in the trial.** It is disabled site-wide for the same foreign key. Options: "Reopen
   `/organization/update`; `delete` stays off until an organization's records can be kept" (recommended); "Reopen
   both, with a before-hook that refuses an organization that has activity"; "Reopen both as Better Auth ships them".
5. **Where the reads go.** Options: "Through Better Auth's adapter on the same Database" (recommended: one store, and
   the cross-organization reads still work); "Through `api` with the person's headers"; "Drizzle, pointed at the store
   the stage chose".
6. **The reader's language on `user`.** Options: "`api.updateUser` with the person's headers, `language` as an
   additional field" (recommended); "Stays our own write".
7. **Audit lines.** Today each write and its activity line are one D1 batch. Through `api`, they cannot share a
   batch, and on a PostgreSQL stage they never could. Options: "Written in Better Auth's organization after-hooks"
   (recommended: the line exists only if the write happened); "Written by the adapter after the call returns"; "An
   outbox read on the next request".

## Acceptance

- [ ] The site's `BetterAuth.layer` builds Alchemy's `BetterAuth` on the same Database as today and exposes `api`:
  the driver's tests and `bun run beep app auth schema --check` pass in hosted CI.
- [ ] No file of `packages/access/host/src` writes `user`, `member`, `organization`, `team`, `teamMember`,
  `organizationRole` or `apikey` with Drizzle or raw SQL, except the writes this SPEC names as ours, each with its
  reason in a comment: a check of `bun run check` (a law or a lint) says so in hosted CI.
- [ ] The access host's tests, and better-auth-plugins' hosted plugin suite, pass in hosted CI with the ports.
- [ ] The integration trial serves `/organization/update` and `/organization/delete` again (as open question 4
  settles), proved by the hosted integration workflow with a receipt in `history/`.
- [ ] Staging moves to PostgreSQL with one store (better-auth-plugins step 20), its route list no longer limited,
  with stable identifiers read before and after, in a receipt in `history/`.
- [ ] Every open question above is answered by Benjamin and recorded in the exploration's `decisions/`.

## Decisions

- [Server-side auth operations go through Better Auth's api; a new goal now, step 20 waits](../../explorations/ideal-architecture/decisions/2026-12-09-server-auth-operations-go-through-better-auth-api.md).
- [The site's driver is built on Alchemy's Better Auth now](../../explorations/ideal-architecture/decisions/2026-12-09-the-site-driver-is-built-on-alchemy-better-auth-now.md).
- [Better Auth: Alchemy's package at move 2, the driver stays the seam](../../explorations/ideal-architecture/DECISIONS.md) (2026-11-26), whose part 2 this goal carries out for the site; its I3 (`migrate: false`) stands.
