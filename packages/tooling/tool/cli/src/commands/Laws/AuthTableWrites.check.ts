/**
 * The auth table writes law refuses every Drizzle or raw SQL write to Better Auth's seven tables (`user`, `member`,
 * `organization`, `team`, `teamMember`, `organizationRole`, `apikey`) inside the access host's source outside the
 * named exceptions. Server-side writes go through Better Auth's `api` instead so hooks, plugins, permission checks
 * and single-store PostgreSQL stages stay aligned.
 *
 * **Details**
 *
 * Six files hold named exceptions with exact place counts: `PeopleStore.remove` (soft unlink preserving foreign
 * keys), `GroupStore.grant`/`revoke` (custom `member.definedRole`), `DirectoryHandoff.relinkRemoved` and
 * `grantDirectoryViewer` (tombstone relink and headerless SCIM directory actor), `AccountRecovery.reset`
 * (atomic single-statement PostgreSQL CTE for operator two-factor recovery), `MemberRowStore.write` (the
 * projection that writes an organization's events to its member rows and its anchor) and the first demo claim
 * (one verified account inserted together with spending a private invitation).
 *
 * decision: account-recovery-user-write-stays-ours
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { authTableWritePlaces } from "./internal/authTableWritesCode.ts"
import type { ListedSource, ListedSpec } from "./internal/listed.ts"
import { listedLawOf, listedSentence } from "./internal/listed.ts"
import type { Node } from "./internal/tryCode.ts"

/**
 * What the auth table writes law is.
 *
 * @category constants
 */
export const authTableWritesSpec: ListedSpec = {
  check: "auth-table-writes:check",
  rule: "every write to Better Auth's tables in the access host goes through Better Auth's server api, never Drizzle or raw SQL outside the named exceptions",
  instead:
    "a Drizzle or raw SQL write to Better Auth's tables (user, member, organization, team, teamMember, organizationRole, apikey): call the matching BetterAuth.api endpoint with the acting headers when session-scoped instead, or record a decision if Better Auth has no endpoint for the write",
  ledger: O.none(),
  leftOut: [],
  leavesHashedKit: false,
  readsFile: Str.startsWith("packages/access/host/src/"),
  offsets: dual(2, (program: Node, _read: ListedSource): ReadonlyArray<number> => authTableWritePlaces(program)),
  exceptions: [
    {
      file: "packages/access/host/src/PeopleStore.adapter.ts",
      places: 1,
      reason:
        'PeopleStore.remove keeps the member row with userId cleared and removedAt stamped because activity and imports reference member.id, whereas Better Auth\'s removeMember deletes the row (decision "2026-12-09-removing-a-member-stays-our-own-write")'
    },
    {
      file: "packages/access/host/src/GroupStore.adapter.ts",
      places: 1,
      reason:
        "GroupStore.grant and GroupStore.revoke write the custom member.definedRole column, which has no Better Auth endpoint, while storing a defined role in member.role would change every read of admin, editor and viewer"
    },
    {
      file: "packages/access/host/src/DirectoryHandoff.adapter.ts",
      places: 2,
      reason:
        'relinkRemoved re-links a retained member tombstone so member.id stays unchanged for activity and imports, and grantDirectoryViewer updates member.role for the SCIM directory actor whose userId is NULL and has no Better Auth session (decision "2026-12-10-directory-handoff-role-grant-stays-ours")'
    },
    {
      file: "packages/access/host/src/internal/recoveryActivity.ts",
      places: 1,
      reason:
        'AccountRecovery.reset clears user.twoFactorEnabled inside one atomic PostgreSQL CTE that verifies operator authority, guards idempotency, deletes the verified factor, revokes sessions and challenges, and records accountRecovery; Better Auth\'s twoFactor plugin has no operator-initiated recovery endpoint (decision "2026-12-11-account-recovery-user-write-stays-ours")'
    },
    {
      file: "packages/access/host/src/internal/demoAccount.ts",
      places: 1,
      reason:
        'A first demo claim inserts a new verified user from the addressed invitation in the same D1 batch that spends its proof. The Better Auth D1 adapter cannot join the ledger batch (decision "2026-12-16-the-first-demo-claim-and-account-commit-together").'
    },
    {
      file: "packages/access/host/src/MemberRowStore.adapter.ts",
      places: 5,
      reason:
        'MemberRowStore.write is the MemberRows projection: the Organization aggregate decides a founding, a join, a change of role and a removal, and its events are written to the organization row, the member row and its activity line in one D1 batch guarded by the projection marker, so a redelivered event writes once; Better Auth\'s api would run its hooks and permission checks a second time for a fact already decided (decision "2026-12-15-member-rows-writes-the-member-its-line-and-the-anchor"); the update that adopts a member row already stored under the added member\'s id (decision "2026-12-16-a-stored-member-row-is-adopted-with-no-new-line")'
    }
  ]
}

/**
 * `laws auth-table-writes [file...]`: over the files named, or every access-host source file when none is.
 *
 * @category programs
 */
export const authTableWrites = (only: ReadonlyArray<string>) => listedLawOf({ spec: authTableWritesSpec, only })

/**
 * The lines `laws auth-table-writes` prints.
 *
 * @category formatting
 */
export const authTableWritesSentence = listedSentence(authTableWritesSpec)
