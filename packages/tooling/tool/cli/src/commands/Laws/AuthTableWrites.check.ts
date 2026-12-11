/**
 * The auth table writes law refuses every Drizzle or raw SQL write to Better Auth's seven tables (`user`, `member`,
 * `organization`, `team`, `teamMember`, `organizationRole`, `apikey`) inside the access host's source outside the
 * named exceptions. Server-side writes go through Better Auth's `api` instead so hooks, plugins, permission checks
 * and single-store PostgreSQL stages stay aligned.
 *
 * **Details**
 *
 * Four files hold named exceptions with exact place counts: `PeopleStore.remove` (soft unlink preserving foreign
 * keys), `GroupStore.grant`/`revoke` (custom `member.definedRole`), `DirectoryHandoff.relinkRemoved` and
 * `grantDirectoryViewer` (tombstone relink and headerless SCIM directory actor), and `AccountRecovery.reset`
 * (atomic single-statement PostgreSQL CTE for operator two-factor recovery).
 *
 * decision: 2026-12-11-account-recovery-user-write-stays-ours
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
