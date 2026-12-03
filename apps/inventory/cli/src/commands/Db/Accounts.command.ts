/**
 * `db accounts`: prints `seeds/accounts.sql`, sign-in accounts for the seeded people, for local development only.
 *
 *   bun cli/src/bin.main.ts db accounts > seeds/accounts.sql
 *
 * `bun run dev` (`db migrate`) applies that file to the local database after the migrations. It is not a migration,
 * so a deployed database never gets these accounts. Passwords are hashed with Better Auth's own `hashPassword`
 * (scrypt), so the rows are what its sign-up would have written. The accounts and their password are defined once,
 * in `@inventory/access-host/TestAccounts`, which the sign-in page's list is read through as well.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as Formatter from "effect/Formatter"
import * as Command from "effect/cli/Command"

import { hashPassword } from "better-auth/crypto"

import { decodedSeededAccounts, testAccountPassword } from "@inventory/access-host/TestAccounts"

import { CommandFailed } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"
import { accountsSql } from "./Accounts.rules.ts"

/**
 * The SQL, each account's password hashed in the list's order.
 *
 * @category commands
 */
export const accounts = Effect.fn("db.accounts")(function* (): Effect.fn.Return<void, CommandFailed> {
  const hashed = yield* Effect.forEach(
    decodedSeededAccounts,
    (account) =>
      Effect.tryPromise({
        try: () => hashPassword(testAccountPassword),
        catch: (cause) =>
          CommandFailed.make({ message: `The test password could not be hashed: ${Formatter.format(cause)}` })
      }).pipe(Effect.map((hash) => ({ account, hash }))),
    { concurrency: 1 }
  )
  yield* Console.log(A.join(accountsSql({ password: testAccountPassword, accounts: hashed }), "\n"))
})

/**
 * `db accounts`.
 *
 * @category commands
 */
export const accountsCommand = Command.make("accounts", {}, () => accounts()).pipe(
  Command.withDescription("Print seeds/accounts.sql: sign-in accounts for the seeded people, for local development"),
  example({ does: "Prints the sign-in accounts for the seeded people, for local development" })
)
