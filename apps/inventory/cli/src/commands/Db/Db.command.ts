/**
 * `db`: the local database, its migrations, its seeds and its test accounts.
 *
 * @packageDocumentation
 */

import * as Command from "effect/cli/Command"

import { accountsCommand } from "./Accounts.command.ts"
import { migrateCommand } from "./Migrate.command.ts"
import { resetCommand } from "./Reset.command.ts"

/**
 * The `db` group.
 *
 * @category commands
 */
export const dbCommand = Command.make("db").pipe(
  Command.withDescription("The local database"),
  Command.withSubcommands([migrateCommand, resetCommand, accountsCommand])
)
