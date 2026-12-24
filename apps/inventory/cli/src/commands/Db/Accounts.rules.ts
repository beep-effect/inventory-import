/**
 * Only Better Auth's users and credentials. Founding and the first admins link the rehearsal accounts.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Redacted from "effect/Redacted"
import * as Str from "effect/String"

import type { SeededAccount } from "@inventory/access-host/TestAccounts"

/** When every row was made: one fixed instant, so the file is the same on every run but for the hashes. */
const at = "2026-11-13T00:00:00.000Z"

/**
 * A value as an SQL string literal, its quotes doubled: `O'Neil` becomes `'O''Neil'`.
 *
 * @category rules
 */
export const quoted = (value: string): string => `'${Str.replaceAll("'", "''")(value)}'`

/**
 * The file's lines: two comment lines, then each person's rows in the list's order.
 *
 * @category rules
 */
export const accountsSql = (input: {
  readonly password: string
  readonly accounts: ReadonlyArray<{ readonly account: SeededAccount; readonly hash: string }>
}): ReadonlyArray<string> => [
  "-- Test accounts, written by `bun cli/src/bin.main.ts db accounts`. Applied locally by `bun run db:migrate`; never to production.",
  `-- Every account's password is ${quoted(input.password)}. Re-running it changes nothing (INSERT OR IGNORE).`,
  ...A.flatMap(input.accounts, ({ account, hash }) => [
    `INSERT OR IGNORE INTO "user" (id, name, email, emailVerified, image, createdAt, updatedAt) VALUES (${quoted(account.userId)}, ${quoted(account.name)}, ${account.email.pipe(Redacted.value, quoted)}, 1, NULL, ${quoted(at)}, ${quoted(at)});`,
    `INSERT OR IGNORE INTO account (id, accountId, providerId, userId, password, createdAt, updatedAt) VALUES (${quoted(`acc_${Str.slice(4)(account.userId)}`)}, ${quoted(account.userId)}, 'credential', ${quoted(account.userId)}, ${quoted(hash)}, ${quoted(at)}, ${quoted(at)});`
  ])
]
