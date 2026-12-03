/**
 * `db`: the local database, its migrations, its seeds and its test accounts.
 *
 * @packageDocumentation
 */

import * as Command from "effect/cli/Command"

import { example } from "../../Door.data.ts"
import { accountsCommand } from "./Accounts.command.ts"
import { makeMigrationsCommand } from "./MakeMigrations.command.ts"
import { migrateCommand } from "./Migrate.command.ts"
import { resetCommand } from "./Reset.command.ts"
import { studioCommand } from "./Studio.command.ts"
import { violationsCommand } from "./Violations.command.ts"

/**
 * The `db` group.
 *
 * @category commands
 */
export const dbCommand = Command.make("db").pipe(
  Command.withDescription("The local database"),
  example({ words: "--help", does: "Lists the local database's commands" }),
  Command.withSubcommands([
    migrateCommand,
    resetCommand,
    accountsCommand,
    makeMigrationsCommand,
    studioCommand,
    violationsCommand
  ])
)
