/**
 * Generate a named migration or check the declarations against both sources.
 *
 * @packageDocumentation
 */

import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { CommandFailed } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"
import { Migrations } from "./Migrations.service.ts"

/** Generate or check migrations. */
export const makeMigrationsCommand = Command.make(
  "make-migrations",
  {
    name: Flag.String("name").pipe(Flag.withDescription("The name added to the migration folder"), Flag.optional),
    custom: Flag.Boolean("custom").pipe(
      Flag.withDescription("Create a migration for hand-written SQL"),
      Flag.withDefault(false)
    ),
    check: Flag.Boolean("check").pipe(
      Flag.withDescription("Check the snapshot and migrated database without writing a migration"),
      Flag.withDefault(false)
    )
  },
  Effect.fnUntraced(function* ({ name, custom, check }): Effect.fn.Return<void, CommandFailed, Migrations> {
    const migrations = yield* Migrations
    if (check) return yield* migrations.check.pipe(Effect.flatMap(Console.log))
    if (O.isNone(name))
      return yield* CommandFailed.make({
        message: "Give the migration a name with --name, or use --check to check for drift."
      })
    yield* migrations.generate({ name: name.value, custom }).pipe(Effect.flatMap(Console.log))
  })
).pipe(
  Command.provide(Migrations.layer),
  Command.withDescription(
    "Generate a named migration or check that the declarations, snapshot and migrated database agree."
  ),
  example({ words: "--check", does: "Checks for drift without writing a migration" })
)
