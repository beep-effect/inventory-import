/**
 * The SQL of `seeds/accounts.sql`: for each seeded person a user, a credential account with the password's hash, and
 * the memberships that link them to the seeded organizations. Re-applying it changes nothing (INSERT OR IGNORE, and
 * an UPDATE guarded by `userId IS NULL`).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Redacted from "effect/Redacted"
import * as Str from "effect/String"

import type { SeededAccount } from "@inventory/access-host/TestAccounts"
import { MembershipAction } from "@inventory/access-host/TestAccounts"

/** When every row was made: one fixed instant, so the file is the same on every run but for the hashes. */
const at = "2026-11-13T00:00:00.000Z"

/**
 * A value as an SQL string literal, its quotes doubled.
 *
 * @example
 * quoted("O'Neil") // "'O''Neil'"
 *
 * @category rules
 */
export const quoted = (value: string): string => `'${Str.replaceAll("'", "''")(value)}'`

/**
 * The file's lines: two comment lines, then each person's rows in the list's order. Each email is opened here, the
 * one place the seeds' file is written, as the text the `user` table holds.
 *
 * @category rules
 */
export const accountsSql = (input: {
  readonly password: string
  readonly accounts: ReadonlyArray<{ readonly account: SeededAccount; readonly hash: string }>
}): ReadonlyArray<string> => [
  "-- Test accounts, written by `bun cli/src/bin.main.ts db accounts`. Applied locally by `bun run db:migrate`; never to production.",
  `-- Every account's password is ${quoted(input.password)}. Re-running it changes nothing (INSERT OR IGNORE, guarded UPDATE).`,
  ...A.flatMap(input.accounts, ({ account, hash }) => [
    `INSERT OR IGNORE INTO "user" (id, name, email, emailVerified, image, createdAt, updatedAt) VALUES (${quoted(account.userId)}, ${quoted(account.name)}, ${account.email.pipe(Redacted.value, quoted)}, 1, NULL, ${quoted(at)}, ${quoted(at)});`,
    `INSERT OR IGNORE INTO account (id, accountId, providerId, userId, password, createdAt, updatedAt) VALUES (${quoted(`acc_${Str.slice(4)(account.userId)}`)}, ${quoted(account.userId)}, 'credential', ${quoted(account.userId)}, ${quoted(hash)}, ${quoted(at)}, ${quoted(at)});`,
    ...A.map(
      account.memberships,
      MembershipAction.match({
        // One of the people seeds/organizations.sql holds: link the existing member row to the account.
        LinkExisting: ({ memberId }) =>
          `UPDATE member SET userId = ${quoted(account.userId)} WHERE id = ${quoted(memberId)} AND userId IS NULL;`,
        // A second organization for the same person, joined after the first, so a new session still opens in the first.
        CreateMembership: ({ memberId, organizationId, role }) =>
          `INSERT OR IGNORE INTO member (id, organizationId, name, role, userId, createdAt) VALUES (${quoted(memberId)}, ${quoted(organizationId)}, ${quoted(account.name)}, ${quoted(role)}, ${quoted(account.userId)}, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));`
      })
    )
  ])
]
